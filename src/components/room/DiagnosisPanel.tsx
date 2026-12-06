import { DiagnosisForm } from "@/components/DiagnosisForm";
import { FortuneCard } from "@/components/fortuneCard";
import { Icon } from "@/components/ui/Icon";
import type { DiagnosisResult } from "@/pages/api/fortune";
import type { Lang } from "./types";

export type DiagnosisStep = "hidden" | "name" | "questions" | "loading" | "result";
type AnswerItem = { question: string; answer: string };

type Props = {
  lang: Lang;
  step: DiagnosisStep;
  name: string;
  onNameChange: (v: string) => void;
  onNext: () => void;
  onClose: () => void;
  onSubmit: (answers: AnswerItem[]) => void;
  onQuestionShow?: (text: string) => void;
  onExpressionChange?: (key: string) => void;
  fortune: DiagnosisResult | null;
  isSignedIn: boolean;
  onSignIn: () => void;
};

const L = {
  ja: {
    title: "性格診断", result: "診断結果", close: "閉じる",
    intro: "3つの質問で、あなたの考えを聴かせてね。答えから、わたしが全肯定で性格診断するよ",
    ask: "まず、あなたのよびかたを教えてね",
    namePh: "名前やよびかた", next: "次へ",
    signIn: "サインインして、結果について話そう",
  },
  en: {
    title: "Personality diagnosis", result: "Your result", close: "Close",
    intro: "I'll ask you 3 questions about how you think, then give you my all-affirming personality diagnosis",
    ask: "First, tell me what to call you",
    namePh: "Your name or nickname", next: "Next",
    signIn: "Sign in with Bluesky to talk about your result",
  },
};

/** 画面下の診断カード。名前 → 3つの質問 → 結果 */
export function DiagnosisPanel(p: Props) {
  const l = L[p.lang];
  const isResult = p.step === "result";
  const canNext = p.name.trim().length > 0;
  return (
    <div className="room-bottom" style={isResult ? { top: "max(176px, 24dvh)" } : undefined}>
      <section
        className="ui-card animate-rise"
        style={{ padding: 20, gap: 16, flexShrink: 1, minHeight: 0, overflowY: isResult ? "auto" : "visible" }}
      >
        <header className="ui-row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500, color: "var(--ink-1)" }}>
            {isResult ? l.result : l.title}
          </h2>
          {p.step !== "loading" && (
            <button
              type="button"
              className="ui ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm"
              onClick={p.onClose}
              aria-label={l.close}
              title={l.close}
            >
              <Icon name="close" />
            </button>
          )}
        </header>

        {p.step === "name" && (
          <>
            <div className="flex flex-col" style={{ gap: 4 }}>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: "var(--ink-1)" }}>{l.intro}</p>
              <p style={{ margin: 0, fontSize: 14, color: "var(--ink-2)" }}>{l.ask}</p>
            </div>
            <input
              type="text"
              className="ui ui-input"
              value={p.name}
              onChange={(e) => p.onNameChange(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && canNext) p.onNext(); }}
              placeholder={l.namePh}
              aria-label={l.namePh}
              maxLength={30}
              autoFocus
            />
            <button
              type="button"
              className="ui ui-btn ui-btn--primary ui-btn--lg ui-btn--block"
              onClick={() => { if (canNext) p.onNext(); }}
              disabled={!canNext}
            >
              {l.next}
              <Icon name="arrowRight" />
            </button>
          </>
        )}

        {p.step === "questions" && (
          <DiagnosisForm
            lang={p.lang}
            onSubmit={p.onSubmit}
            onQuestionShow={p.onQuestionShow}
            onExpressionChange={p.onExpressionChange}
          />
        )}

        {isResult && p.fortune && (
          <>
            <FortuneCard name={p.name} fortune={p.fortune} lang={p.lang} />
            {!p.isSignedIn && (
              <button type="button" className="ui ui-btn ui-btn--primary ui-btn--lg ui-btn--block" onClick={p.onSignIn}>
                {l.signIn}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
