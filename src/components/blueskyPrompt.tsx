import { useState } from 'react';
import { Icon } from './ui/Icon';

type Props = {
  lang: 'ja' | 'en';
  isSignedIn: boolean;
  onSignIn: (handle: string) => Promise<void>;
};

const LABELS = {
  ja: {
    desc: 'Blueskyのアカウントでサインインすると、botたんとお部屋でもっと話せるよ',
    placeholder: 'user.bsky.social',
    handleLabel: 'Blueskyのハンドル',
    signIn: 'サインイン',
    signing: '接続中',
    error: 'サインインに失敗しました。ハンドルを確認してね',
    popupBlocked: 'ポップアップがブロックされました。許可してから再試行してください。',
    chatReady: 'botたんのお部屋へようこそ。たくさん話してね',
    noAccount: 'Blueskyのアカウントを作る（無料）',
  },
  en: {
    desc: 'Sign in with your Bluesky account to talk more with bot-tan in the room',
    placeholder: 'user.bsky.social',
    handleLabel: 'Bluesky handle',
    signIn: 'Sign in',
    signing: 'Connecting',
    error: 'Sign-in failed. Please check your handle and try again.',
    popupBlocked: 'Popup was blocked. Please allow popups and try again.',
    chatReady: "Welcome to bot-tan's room. Let's talk a lot",
    noAccount: "Create a Bluesky account (free)",
  },
};

export function BlueskyPrompt({ lang, isSignedIn, onSignIn }: Props) {
  const l = LABELS[lang];
  const [handle, setHandle] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (isSignedIn) {
    return (
      <p className="ui-row" style={{ margin: 0, fontSize: 14, color: 'var(--ink-2)' }}>
        <span className="ui-presence" data-live="true" style={{ animation: 'none' }} />
        {l.chatReady}
      </p>
    );
  }

  const handleSubmit = async () => {
    const trimmed = handle.trim().replace(/^@/, '');
    if (!trimmed || isLoading) return;
    setErrorMsg('');
    setIsLoading(true);
    try {
      await onSignIn(trimmed);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      if (msg.toLowerCase().includes('popup') || msg.toLowerCase().includes('blocked')) {
        setErrorMsg(l.popupBlocked);
      } else {
        setErrorMsg(l.error);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col" style={{ gap: 16 }}>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: 'var(--ink-2)' }}>{l.desc}</p>

      <div className="flex flex-col" style={{ gap: 8 }}>
        <div className="ui-row">
          <input
            type="text"
            className="ui ui-input ui-input--sm"
            value={handle}
            onChange={(e) => { setHandle(e.target.value); setErrorMsg(''); }}
            onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleSubmit()}
            placeholder={l.placeholder}
            aria-label={l.handleLabel}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            disabled={isLoading}
          />
          <button
            type="button"
            className="ui ui-btn ui-btn--primary"
            onClick={handleSubmit}
            disabled={!handle.trim() || isLoading}
          >
            {isLoading && <span className="ui-spinner ui-spinner--on-mint" style={{ width: 14, height: 14 }} />}
            {isLoading ? l.signing : l.signIn}
          </button>
        </div>
        {errorMsg && (
          <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--danger)' }}>{errorMsg}</p>
        )}
      </div>

      <a
        href="https://bsky.app/"
        target="_blank"
        rel="noopener noreferrer"
        className="ui-row"
        style={{ fontSize: 13, color: 'var(--mint-ink)', textDecoration: 'none', alignSelf: 'flex-start' }}
      >
        {l.noAccount}
        <Icon name="external" />
      </a>
    </div>
  );
}
