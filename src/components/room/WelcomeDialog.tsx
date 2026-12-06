import { Icon } from "@/components/ui/Icon";
import type { Lang } from "./types";

type Props = {
  lang: Lang;
  isSpeaking: boolean;
  onPlay: () => void;
};

/** 招待リンクから来た人向け。自動再生ブロックを避けるため、ここでのクリックを起点に音声を流す */
export function WelcomeDialog({ lang, isSpeaking, onPlay }: Props) {
  const ja = lang === "ja";
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center ui-scrim animate-rise" style={{ padding: 16 }}>
      <div
        role="dialog"
        aria-modal="true"
        className="ui-card items-center text-center"
        style={{ width: "100%", maxWidth: 400, padding: 32, gap: 16, background: "var(--paper-solid)" }}
      >
        <span
          className="flex items-center justify-center"
          style={{ width: 48, height: 48, borderRadius: 16, background: "var(--mint-soft)", color: "var(--mint-ink)" }}
        >
          <Icon name="mail" />
        </span>
        <div className="flex flex-col" style={{ gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 500, color: "var(--ink-1)" }}>
            {ja ? "お部屋の準備ができました" : "Your room is ready"}
          </h2>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: "var(--ink-2)" }}>
            {ja
              ? "botたんがお迎えのメッセージを用意して待ってるよ。お部屋に入って聞いてみてね"
              : "bot-tan has a welcome message waiting for you. Step inside to hear it"}
          </p>
        </div>
        <button
          type="button"
          className="ui ui-btn ui-btn--primary ui-btn--lg ui-btn--block"
          onClick={onPlay}
          disabled={isSpeaking}
        >
          {isSpeaking
            ? <><span className="ui-spinner ui-spinner--on-mint" />{ja ? "準備中" : "Preparing"}</>
            : (ja ? "お部屋に入る" : "Enter the room")}
        </button>
      </div>
    </div>
  );
}
