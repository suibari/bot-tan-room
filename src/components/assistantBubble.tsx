import { parseLanguageContent, stripEmotionTags } from "@/utils/languageParser";
import { useState, useEffect, useRef } from "react";

type Props = {
  message: string;
  lang: "ja" | "en";
  isSpeaking?: boolean;
  showTrigger?: number;
  className?: string;
};

const DISMISS_DELAY_MS = 3500;
const FADE_DURATION_MS = 600;

export function AssistantBubble({ message, lang, isSpeaking = false, showTrigger = 0, className = "" }: Props) {
  const localizedRaw = parseLanguageContent(message, lang);
  const cleanMessage = stripEmotionTags(localizedRaw);

  const [visible, setVisible] = useState(Boolean(cleanMessage));
  const [fading, setFading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  // 新しいメッセージ or トリガー更新で吹き出しを表示
  useEffect(() => {
    if (!cleanMessage) {
      setVisible(false);
      setFading(false);
      clearTimer();
      return;
    }
    setVisible(true);
    setFading(false);
    clearTimer();
  }, [message, showTrigger]); // eslint-disable-line react-hooks/exhaustive-deps

  // 表示中かつ喋り終わったら自動消去タイマーを開始
  useEffect(() => {
    clearTimer();
    if (!visible) return;
    if (isSpeaking) return;

    timerRef.current = setTimeout(() => {
      setFading(true);
      setTimeout(() => setVisible(false), FADE_DURATION_MS);
    }, DISMISS_DELAY_MS);

    return clearTimer;
  }, [visible, isSpeaking]);

  const title = lang === "ja" ? "botたん" : "bot-tan";

  if (!cleanMessage || !visible) return null;

  return (
    <div
      className={`ui-card max-h-[28vh] overflow-y-auto ${className}`}
      style={{
        gap: 4,
        padding: "16px 20px",
        borderRadius: 20,
        opacity: fading ? 0 : 1,
        transition: `opacity ${FADE_DURATION_MS}ms var(--ease)`,
      }}
      aria-live="polite"
    >
      <div className="ui-row" style={{ gap: 8 }}>
        <span className="ui-presence" data-live={isSpeaking} />
        <span className="ui-meta" style={{ color: "var(--mint-ink)", fontWeight: 500 }}>{title}</span>
      </div>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.7, color: "var(--ink-1)" }}>
        {cleanMessage}
      </p>
    </div>
  );
}
