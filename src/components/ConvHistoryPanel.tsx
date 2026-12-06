import { Message } from "@/features/messages/messages";
import { parseLanguageContent, stripEmotionTags } from "@/utils/languageParser";
import { Icon } from "./ui/Icon";

type Props = {
  chatLog: Message[];
  lang: "ja" | "en";
  onClose: () => void;
};

/** 左から出る会話りれき。あなたの発言は右、botたんは左 */
export function ConvHistoryPanel({ chatLog, lang, onClose }: Props) {
  const ja = lang === "ja";
  return (
    <>
      <div className="absolute inset-0 ui-scrim" style={{ zIndex: 40, opacity: 0.6 }} onClick={onClose} />

      <aside
        className="absolute animate-slideInLeft flex flex-col"
        style={{
          zIndex: 41,
          top: 0,
          left: 0,
          bottom: 0,
          width: "min(400px, 90vw)",
          background: "var(--paper-solid)",
          borderRight: "1px solid var(--line)",
          borderRadius: "0 20px 20px 0",
          boxShadow: "var(--shadow-float)",
        }}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        tabIndex={-1}
        aria-label={ja ? "りれき" : "History"}
      >
        <header
          className="ui-row shrink-0"
          style={{
            justifyContent: "space-between",
            padding: "max(24px, env(safe-area-inset-top)) 20px 16px 24px",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <div className="ui-row" style={{ alignItems: "baseline" }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500, color: "var(--ink-1)" }}>{ja ? "りれき" : "History"}</h2>
            <span className="ui-meta" style={{ fontVariantNumeric: "tabular-nums" }}>
              {chatLog.length}{ja ? "件" : " messages"}
            </span>
          </div>
          <button
            type="button"
            className="ui ui-btn ui-btn--ghost ui-btn--icon"
            onClick={onClose}
            aria-label={ja ? "閉じる" : "Close"}
            title={ja ? "閉じる" : "Close"}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto flex flex-col" style={{ padding: "16px 16px 32px", gap: 12 }}>
          {chatLog.length === 0 ? (
            <div className="flex flex-col items-center" style={{ paddingTop: 48, gap: 8, color: "var(--ink-3)", fontSize: 14 }}>
              <Icon name="history" />
              {ja ? "まだ会話がないよ" : "No conversations yet"}
            </div>
          ) : (
            chatLog.map((msg, i) => <HistoryItem key={i} msg={msg} lang={lang} />)
          )}
        </div>
      </aside>
    </>
  );
}

function HistoryItem({ msg, lang }: { msg: Message; lang: "ja" | "en" }) {
  const isUser = msg.role === "user";
  const content = isUser ? msg.content : stripEmotionTags(parseLanguageContent(msg.content, lang));
  const name = isUser ? (msg.userName || (lang === "ja" ? "あなた" : "You")) : (lang === "ja" ? "botたん" : "bot-tan");

  return (
    <div className="flex flex-col" style={{ alignItems: isUser ? "flex-end" : "flex-start", gap: 4 }}>
      <div className="ui-row ui-meta" style={{ gap: 8 }}>
        <span style={{ color: isUser ? "var(--ink-2)" : "var(--mint-ink)", fontWeight: 500 }}>{name}</span>
        {msg.timestamp != null && (
          <span style={{ fontVariantNumeric: "tabular-nums" }}>
            {new Date(msg.timestamp).toLocaleString(lang === "ja" ? "ja-JP" : "en-US", {
              month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
            })}
          </span>
        )}
      </div>
      <p
        style={{
          margin: 0,
          maxWidth: "88%",
          padding: "8px 12px",
          borderRadius: isUser ? "14px 4px 14px 14px" : "4px 14px 14px 14px",
          background: isUser ? "var(--blush-soft)" : "#fff",
          border: isUser ? "1px solid transparent" : "1px solid var(--line)",
          fontSize: 14,
          lineHeight: 1.6,
          color: "var(--ink-1)",
          wordBreak: "break-word",
        }}
      >
        {content}
      </p>
    </div>
  );
}
