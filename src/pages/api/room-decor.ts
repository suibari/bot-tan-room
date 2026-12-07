import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const runtime = 'edge';

/** 部屋に同時に飾る数。古いものから外れる（ops/gift-decor.md）。 */
const MAX_ITEMS = 5;
/** 署名URLの有効期限。応答のキャッシュより十分長くする。 */
const URL_TTL_SEC = 3600;

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });

type Row = { id: number; content: string; decor_size: string | null; decor_image_key: string };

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
    select: 'id,content,decor_size,decor_image_key',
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
    // 描画ワーカーがこの行のために生成するキーだけに署名を限定する。
    const result: Row[] = await res.json();
    rows = result.filter(({ id, decor_image_key }) =>
      Number.isSafeInteger(id) && id > 0 && decor_image_key === `decor/${id}.png`,
    );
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
    const items = await Promise.all(rows.map(async (row) => ({
      id: row.id,
      url: await getSignedUrl(r2, new GetObjectCommand({ Bucket: bucketName, Key: row.decor_image_key }), { expiresIn: URL_TTL_SEC }),
      content: row.content,
      size: row.decor_size === 'S' || row.decor_size === 'L' ? row.decor_size : 'M',
    })));
    // 全員に同じ内容なので短くキャッシュする。署名URLの期限（1時間）より十分短く。
    return json({ items }, 200, { 'Cache-Control': 'public, max-age=60, s-maxage=300' });
  } catch (e) {
    console.error('[API room-decor] Signing error:', e);
    return json({ message: 'Internal Server Error' }, 500);
  }
}
