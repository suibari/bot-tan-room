import { useState } from 'react';
import { sendGAEvent } from "@next/third-parties/google";
import type { DiagnosisResult } from '@/pages/api/fortune';

type Props = {
  name: string;
  fortune: DiagnosisResult;
  lang: 'ja' | 'en';
  isSpeaking?: boolean;
};

const LABELS = {
  ja: {
    heading: 'botたんからのメッセージ',
    shareX: 'X でシェア',
    shareBsky: 'Bluesky でシェア',
    sharing: '準備中',
  },
  en: {
    heading: 'A message from bot-tan',
    shareX: 'Share on X',
    shareBsky: 'Share on Bluesky',
    sharing: 'Preparing',
  },
};

export function FortuneCard({ name, fortune, lang }: Props) {
  const l = LABELS[lang];
  const BASE = process.env.NEXT_PUBLIC_BASE_URL ?? 'https://room.bot-tan.com';

  // KV保存は「シェアボタンを押したとき」だけ行う
  const [isSharingX, setIsSharingX] = useState(false);
  const [isSharingBsky, setIsSharingBsky] = useState(false);

  const analysis = lang === 'ja' ? fortune.analysis_ja : fortune.analysis_en;
  const comparisons = fortune.comparisons.map((c) => ({
    category: lang === 'ja' ? c.category_ja : c.category_en,
    value: lang === 'ja' ? c.value_ja : c.value_en,
  }));

  const compSummary = comparisons.map((c) => `${c.category}: ${c.value}`).join(' / ');

  /** KVに保存してシェアURLを生成する。失敗時はフォールバックの長いURLを返す */
  const buildShareUrl = async (): Promise<string> => {
    const fallbackParams = new URLSearchParams({
      name,
      analysis,
      c1: `${comparisons[0].category}／${comparisons[0].value}`,
      c2: `${comparisons[1].category}／${comparisons[1].value}`,
      c3: `${comparisons[2].category}／${comparisons[2].value}`,
      lang,
    });
    const fallbackUrl = `${BASE}/share?${fallbackParams.toString()}`;

    try {
      const response = await fetch('/api/share/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          analysis_ja: fortune.analysis_ja,
          analysis_en: fortune.analysis_en,
          comparisons: fortune.comparisons,
          lang,
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as { id: string };
        if (data.id) {
          console.log('[FortuneCard] Generated short share ID:', data.id);
          return `${BASE}/share?id=${data.id}`;
        }
      }
    } catch (error) {
      console.error('[FortuneCard] KV save failed, falling back to long URL:', error);
    }

    return fallbackUrl;
  };

  const handleShareX = async () => {
    if (isSharingX) return;
    setIsSharingX(true);
    try {
      sendGAEvent('event', 'share', { method: 'x' });
      const shareUrl = await buildShareUrl();
      const shareText =
        lang === 'ja'
          ? `${name}さんとお部屋で話したよ 🌸\n\n${compSummary}\n\nBotたんのお部屋 👉 ${shareUrl}\n\n#botたんのお部屋`
          : `${name} talked in Bot-tan's Room 🌸\n\n${compSummary}\n\nVisit Bot-tan's Room 👉 ${shareUrl}\n\n#BottanRoom`;
      window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`, '_blank');
    } finally {
      setIsSharingX(false);
    }
  };

  const handleShareBsky = async () => {
    if (isSharingBsky) return;
    setIsSharingBsky(true);
    try {
      sendGAEvent('event', 'share', { method: 'bluesky' });
      const shareUrl = await buildShareUrl();
      const shareText =
        lang === 'ja'
          ? `${name}さんとお部屋で話したよ 🌸\n${analysis}\n\n${compSummary}\n\nBotたんのお部屋 👉 ${shareUrl}\n\n#botたんのお部屋`
          : `${name} talked in Bot-tan's Room 🌸\n${analysis}\n\n${compSummary}\n\nVisit Bot-tan's Room 👉 ${shareUrl}\n\n#BottanRoom`;
      window.open(`https://bsky.app/intent/compose?text=${encodeURIComponent(shareText)}`, '_blank');
    } finally {
      setIsSharingBsky(false);
    }
  };

  return (
    <div className="flex flex-col" style={{ gap: 16 }}>
      <p className="ui-meta" style={{ margin: 0 }}>
        {l.heading}
        <span style={{ color: 'var(--ink-2)' }}> · {name}</span>
      </p>

      <p className="fortune-analysis animate-rise">{analysis}</p>

      <dl className="fortune-traits">
        {comparisons.map(({ category, value }) => (
          <div key={category}>
            <dt>{category}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="ui-row">
        <button
          type="button"
          className="ui ui-btn ui-btn--quiet"
          style={{ flex: 1, minWidth: 0 }}
          onClick={handleShareX}
          disabled={isSharingX || isSharingBsky}
        >
          {isSharingX ? l.sharing : l.shareX}
        </button>
        <button
          type="button"
          className="ui ui-btn ui-btn--quiet"
          style={{ flex: 1, minWidth: 0 }}
          onClick={handleShareBsky}
          disabled={isSharingX || isSharingBsky}
        >
          {isSharingBsky ? l.sharing : l.shareBsky}
        </button>
      </div>
    </div>
  );
}
