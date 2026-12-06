import type { Lang } from "./types";

/** 返答・診断・音声の待ち時間に画面中央へ出す小さな表示 */
export function ThinkingIndicator({ lang, reason }: { lang: Lang; reason: "diagnosis" | "chat" }) {
  const text = reason === "diagnosis"
    ? (lang === "ja" ? "あなたの回答を読んでるよ" : "Reading your answers")
    : (lang === "ja" ? "考え中" : "Thinking");
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
      <div className="ui-card animate-rise" role="status" style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: "12px 20px", borderRadius: 24 }}>
        <span className="ui-spinner" />
        <span style={{ fontSize: 15, color: "var(--ink-1)" }}>{text}</span>
      </div>
    </div>
  );
}
