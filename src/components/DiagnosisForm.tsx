import { useState, useMemo, useEffect } from 'react';
import { DEEP_QUESTIONS, ACCEPTANCE_QUESTIONS } from '@/data/questions';
import { Icon } from './ui/Icon';

type AnswerItem = { question: string; answer: string };

type Props = {
  lang: 'ja' | 'en';
  onSubmit: (answers: AnswerItem[]) => void;
  onQuestionShow?: (text: string) => void;
  /** 質問が切り替わるたびに発火。引数は表情キー文字列 */
  onExpressionChange?: (expressionKey: string) => void;
};

const LABELS = {
  ja: {
    next: '次へ',
    submit: '診断する',
    placeholder: '30文字以内で答えてね',
    progress: (current: number, total: number) => `${current} / ${total}`,
    disclaimer: '回答はデータベースに保存されず、AIの学習にも使われません',
  },
  en: {
    next: 'Next',
    submit: 'Diagnose',
    placeholder: 'Answer in 30 chars or less',
    progress: (current: number, total: number) => `${current} / ${total}`,
    disclaimer: 'Your answers are never saved or used for AI training',
  },
};

/**
 * 質問回答中にランダムで切り替える表情キーの候補リスト。
 * 喜んだり、考えたり、リラックスしたりする表情を含めます。
 */
const QUESTION_EXPRESSIONS = ['thinking', 'halfHappy', 'gentle', 'relaxed'] as const;

export function DiagnosisForm({ lang, onSubmit, onQuestionShow, onExpressionChange }: Props) {
  const l = LABELS[lang];

  const selectedQuestions = useMemo(() => {
    const part1 = [...DEEP_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 2);
    const part2 = [...ACCEPTANCE_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 1);
    return [...part1, ...part2];
  }, []);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState(['', '', '']);

  useEffect(() => {
    // 選択されたUI言語に関わらず、発話は常に日本語のテキストを使用する
    const text = selectedQuestions[currentIndex].ja;
    onQuestionShow?.(text);
    // 質問ごとに候補リストからランダムで表情を切り替える
    const randomExpr = QUESTION_EXPRESSIONS[Math.floor(Math.random() * QUESTION_EXPRESSIONS.length)];
    onExpressionChange?.(randomExpr);
  // selectedQuestions は useMemo で固定。currentIndex の変化のみ追跡
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex]);

  const currentAnswer = answers[currentIndex];
  const canProceed = currentAnswer.trim().length > 0;
  const isLast = currentIndex === 2;

  const handleNext = () => {
    if (!canProceed) return;
    if (isLast) {
      onSubmit(
        selectedQuestions.map((q, i) => ({
          question: lang === 'ja' ? q.ja : q.en,
          answer: answers[i].trim(),
        }))
      );
    } else {
      setCurrentIndex((i) => i + 1);
    }
  };

  const q = selectedQuestions[currentIndex];

  return (
    <div className="flex flex-col" style={{ gap: 16 }}>
      <div className="ui-row" style={{ justifyContent: 'space-between' }}>
        <div className="ui-row" style={{ gap: 4 }} aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              style={{
                width: 24,
                height: 4,
                borderRadius: 2,
                background: i <= currentIndex ? 'var(--mint)' : 'var(--line-strong)',
                transition: 'background-color var(--dur-base) var(--ease)',
              }}
            />
          ))}
        </div>
        <span className="ui-meta" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {l.progress(currentIndex + 1, 3)}
        </span>
      </div>

      <p style={{ margin: 0, minHeight: 48, fontSize: 18, fontWeight: 500, lineHeight: 1.6, color: 'var(--ink-1)' }}>
        {lang === 'ja' ? q.ja : q.en}
      </p>

      <input
        key={currentIndex}
        type="text"
        className="ui ui-input"
        value={currentAnswer}
        onChange={(e) =>
          setAnswers((prev) => prev.map((v, j) => (j === currentIndex ? e.target.value : v)))
        }
        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleNext()}
        placeholder={l.placeholder}
        aria-label={lang === 'ja' ? q.ja : q.en}
        maxLength={30}
        autoFocus
      />

      <button
        type="button"
        className="ui ui-btn ui-btn--primary ui-btn--lg ui-btn--block"
        onClick={handleNext}
        disabled={!canProceed}
      >
        {isLast ? l.submit : l.next}
        {!isLast && <Icon name="arrowRight" />}
      </button>

      <p className="ui-meta" style={{ margin: 0, textAlign: 'center' }}>{l.disclaimer}</p>
    </div>
  );
}
