import { AssistantBubble } from "@/components/assistantBubble";
import { Icon } from "@/components/ui/Icon";
import { DoorPlate } from "./DoorScene";
import { MessageComposer, Suggestions } from "./MessageComposer";
import type { Lang } from "./types";

type Props = {
  lang: Lang;
  isSignedIn: boolean;
  assistantMessage: string;
  isSpeaking: boolean;
  bubbleTrigger: number;
  message: string;
  onMessageChange: (v: string) => void;
  onSubmit: (text: string) => void;
  suggestions: string[];
  onSuggestion: (text: string) => void;
  onSignIn: () => void;
  onEnterChat: () => void;
};

const L = {
  ja: {
    tagline: "ただいまって言える、あなたとのお部屋",
    placeholder: "メッセージ",
    send: "送信",
    suggest: "おすすめ",
    signIn: "Blueskyでサインインして、botたんと遊ぼう",
    signInNote: "詳しくは右上のヘルプを見てね",
    enterChat: "チャットへ",
  },
  en: {
    tagline: "A room where you can always come home",
    placeholder: "Message",
    send: "Send",
    suggest: "Try",
    signIn: "Sign in with Bluesky to play with bot-tan",
    signInNote: "See Help at the top right for details",
    enterChat: "Go to chat",
  },
};

export function LandingPanel(p: Props) {
  const l = L[p.lang];
  return (
    <div className="room-bottom">
      <AssistantBubble message={p.assistantMessage} lang={p.lang} isSpeaking={p.isSpeaking} showTrigger={p.bubbleTrigger} />
      <section className="ui-card animate-rise" style={{ paddingTop: 32 }}>
        <header className="flex flex-col items-center" style={{ gap: 8 }}>
          <h1 style={{ margin: 0 }}><DoorPlate lang={p.lang} /></h1>
          <p className="ui-meta" style={{ margin: 0, fontSize: 13, color: "var(--ink-2)" }}>{l.tagline}</p>
        </header>

        <div className="flex flex-col" style={{ gap: 8 }}>
          <MessageComposer
            value={p.message}
            onChange={p.onMessageChange}
            onSubmit={() => p.onSubmit(p.message)}
            placeholder={l.placeholder}
            sendLabel={l.send}
          />
          <Suggestions label={l.suggest} items={p.suggestions} onPick={p.onSuggestion} />
        </div>

        {p.isSignedIn ? (
          <button type="button" className="ui ui-btn ui-btn--primary ui-btn--lg ui-btn--block" onClick={p.onEnterChat}>
            {l.enterChat}
            <Icon name="arrowRight" />
          </button>
        ) : (
          <div className="flex flex-col items-center" style={{ gap: 8 }}>
            <button type="button" className="ui ui-btn ui-btn--primary ui-btn--lg ui-btn--block" onClick={p.onSignIn}>
              {l.signIn}
            </button>
            <span className="ui-meta">{l.signInNote}</span>
          </div>
        )}
      </section>
    </div>
  );
}
