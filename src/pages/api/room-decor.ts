import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const runtime = 'edge';

/** 部屋に同時に飾る数。古いものから外れる（ops/gift-decor.md）。 */
const MAX_ITEMS = 5;
/** 署名URLの有効期限。応答のキャッシュより十分長くする。 */
const URL_TTL_SEC = 3600;

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });

type Row = {
  id: number;
  content: string;
  decor_size: string | null;
  decor_image_key: string;
  decor_display_until: string;
};

/**
 * いま飾っているプレゼントを返す。部屋に来た全員に同じものを見せるので認証は要らない。
 * 誰が贈ったか（did）は返さない。
 * 描画は自宅のワーカー（bot-tan-room-worker の decor/）が行い、ready と期限を書く。
 */
export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') return json({ message: 'Method Not Allowed' }, 405);

  const DB_URL = process.env.DB_URL ?? 'https://db.suibari.com';
  const CF_ID = process.env.CF_ACCESS_CLIENT_ID_DB;
  const CF_SECRET = process.env.CF_ACCESS_CLIENT_SECRET_DB;
  const accountId = process.env.CF_ACCOUNT_ID;
  const accessKeyId = process.env.CF_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CF_R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.CF_R2_BUCKET_NAME;

  if (!CF_ID || !CF_SECRET || !accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    console.error('[API room-decor] Server configuration missing');
    return json({ message: 'Server Configuration Error' }, 500);
  }

  const query = new URLSearchParams({
    decor_status: 'eq.ready',
    decor_display_until: `gt.${new Date().toISOString()}`,
    decor_image_key: 'not.is.null',
    order: 'decor_display_until.desc',
    limit: String(MAX_ITEMS),
    select: 'id,content,decor_size,decor_image_key,decor_display_until',
  });

  let rows: Row[];
  try {
    const res = await fetch(`${DB_URL}/gifts?${query}`, {
      headers: {
        'Accept-Profile': 'affirmative_bot',
        'cf-access-client-id': CF_ID,
        'cf-access-client-secret': CF_SECRET,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });
    if (!res.ok) throw new Error(`DB fetch failed with status ${res.status}`);
    rows = await res.json();
  } catch (e) {
    console.error('[API room-decor] DB error:', e);
    return json({ message: 'Internal Server Error' }, 500);
  }

  try {
    const r2 = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    const signed = await Promise.all(rows.map(async (row) => {
      const deadline = Date.parse(row.decor_display_until);
      const signingDate = new Date();
      const remaining = Math.floor((deadline - signingDate.getTime()) / 1000);
      if (!Number.isFinite(remaining) || remaining < 1) return null;
      const expiresIn = Math.min(remaining, URL_TTL_SEC);
      const command = new GetObjectCommand({ Bucket: bucketName, Key: row.decor_image_key });
      return {
        // SigV4 は署名日時を秒単位で扱う。
        urlExpiry: (Math.floor(signingDate.getTime() / 1000) + expiresIn) * 1000,
        item: {
          id: row.id,
          url: await getSignedUrl(r2, command, { expiresIn, signingDate }),
          content: row.content,
          size: row.decor_size === 'S' || row.decor_size === 'L' ? row.decor_size : 'M',
        },
      };
    }));
    const now = Date.now();
    const live = signed.filter((entry): entry is NonNullable<typeof entry> => entry !== null && entry.urlExpiry > now);
    const earliestExpiry = Math.min(...live.map((entry) => entry.urlExpiry));
    const seconds = live.length ? Math.floor((earliestExpiry - now) / 1000) : 0;
    const cacheControl = seconds > 0
      ? `public, max-age=${Math.min(60, seconds)}, s-maxage=${Math.min(300, seconds)}, must-revalidate`
      : 'no-store';
    return json({ items: live.map((entry) => entry.item) }, 200, { 'Cache-Control': cacheControl });
  } catch (e) {
    console.error('[API room-decor] Signing error:', e);
    return json({ message: 'Internal Server Error' }, 500);
  }
}
