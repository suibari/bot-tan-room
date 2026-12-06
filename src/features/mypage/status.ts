type Lang = "ja" | "en";

const HOUR = 3_600_000;
const DAY = 86_400_000;

/** 経過時間（時間単位、切り捨て）。日付がなければ null */
export function hoursSince(date: string | null | undefined, now = Date.now()): number | null {
  if (!date) return null;
  return Math.floor((now - new Date(date).getTime()) / HOUR);
}

/** 経過日数（切り捨て）。日付がなければ null */
export function daysSince(date: string | null | undefined, now = Date.now()): number | null {
  if (!date) return null;
  return Math.floor((now - new Date(date).getTime()) / DAY);
}

/** 占い・分析などのクールダウン。未使用なら常に ready */
export function cooldown(lastAt: string | null | undefined, hours: number, now = Date.now()) {
  const elapsed = hoursSince(lastAt, now);
  if (elapsed === null || elapsed >= hours) return { ready: true as const, remainHours: null };
  return { ready: false as const, remainHours: hours - elapsed };
}

/** conv_history は配列か JSON 文字列で届く。壊れていれば 0 */
export function countConversations(history: unknown): number {
  if (Array.isArray(history)) return history.length;
  if (typeof history !== "string" || !history) return 0;
  try {
    const parsed = JSON.parse(history);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

const MAX_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** 記念日の月日の組み合わせを検証する。問題なければ null */
export function anniversaryDateError(mm: string, dd: string, lang: Lang): string | null {
  if (!!mm !== !!dd) return lang === "ja" ? "月と日の両方を選んでね" : "Select both month and day";
  if (!mm || !dd) return null;
  const m = parseInt(mm, 10);
  const d = parseInt(dd, 10);
  const max = MAX_DAYS[m - 1];
  if (d > max) return lang === "ja" ? `${m}月は${max}日までです` : `Month ${m} has at most ${max} days`;
  return null;
}
