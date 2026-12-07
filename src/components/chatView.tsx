import { useState, useEffect, useCallback } from "react";
import { AssistantBubble } from "./assistantBubble";
import { Icon } from "./ui/Icon";
import { MessageComposer, Suggestions } from "./room/MessageComposer";
import { GUEST_TEMPLATES, SIGNED_IN_TEMPLATES, pickTemplatePair } from "../data/templateMessages";

type Props = {
  lang: "ja" | "en";
  assistantMessage: string;
  isChatProcessing: boolean;
  isSpeaking?: boolean;
  bubbleTrigger?: number;
  onSend: (text: string) => void;
  quotaExceeded?: boolean;
  isInvitationMode?: boolean;
  isSignedIn?: boolean;
  isGiftMode?: boolean;
  onGiftSend?: (text: string) => void;
  isGiftProcessing?: boolean;
  guestTurnCount?: number;
  onRequestSignIn?: () => void;
  greetingMode?: 'tadaima' | 'konnichiwa' | 'hajimemashite' | null;
  onGreeting?: () => void;
};

const LABELS = {
  ja: {
    placeholder: "メッセージ", send: "送信", sendGift: "プレゼントを渡す",
    welcome: "botたんからお迎えのメッセージ", tadaima: "ただいま！", konnichiwa: "こんにちは！", hajimemashite: "はじめまして！",
    giftLabel: 'プレゼント', chatLabel: 'チャット', giftInfo: 'プレゼントについて',
    giftTooltip: 'botたんに1日1回プレゼントをあげよう\n絵になってお部屋にしばらく飾られるよ（名前は出ないよ）\nBlueskyで見せてくれるかも',
    giftPlaceholder: 'プレゼントの名前',
    roomFullTitle: 'お部屋が満員になりました',
    roomFullMsg: '今日はbotたんのお部屋が満員になっちゃった。また明日ね',
    signInPrompt: '続きを話すにはサインインしてね',
    signInBtn: 'Blueskyでサインイン',
    suggest: 'おすすめ',
  },
  en: {
    placeholder: "Message", send: "Send", sendGift: "Give gift",
    welcome: "A welcome message from bot-tan", tadaima: "I'm home!", konnichiwa: "Hello!", hajimemashite: "Nice to meet you!",
    giftLabel: 'Gift', chatLabel: 'Chat', giftInfo: 'About gifts',
    giftTooltip: 'Give bot-tan a gift once a day\nIt becomes a picture shown in the room for a while (your name is not shown)\nBot-tan might show it on Bluesky',
    giftPlaceholder: "Gift name",
    roomFullTitle: 'Room is full',
    roomFullMsg: 'The room is full today. See you tomorrow',
    signInPrompt: 'Sign in to keep chatting',
    signInBtn: 'Sign in with Bluesky',
    suggest: 'Try',
  },
};

/**
 * チャット画面の下部パネル。
 * 上部に botたんの発言バブル、下部にテキスト＋音声入力バーを表示する。
 */
const GIFT_MAX_CHARS = 30;

export function ChatView({ lang, assistantMessage, isChatProcessing, isSpeaking = false, bubbleTrigger = 0, onSend, quotaExceeded = false, isInvitationMode = false, isSignedIn = false, isGiftMode = false, onGiftSend, isGiftProcessing = false, guestTurnCount = 0, onRequestSignIn, greetingMode = null, onGreeting }: Props) {
  const l = LABELS[lang];
  const [userMessage, setUserMessage] = useState("");
  const [giftMessage, setGiftMessage] = useState("");
  const [showGiftInfo, setShowGiftInfo] = useState(false);
  const [speechRecognition, setSpeechRecognition] = useState<SpeechRecognition>();
  const [isMicRecording, setIsMicRecording] = useState(false);

  const templatePool = isSignedIn ? SIGNED_IN_TEMPLATES : GUEST_TEMPLATES;
  const [templatePair, setTemplatePair] = useState<[number, number]>(() =>
    pickTemplatePair(templatePool, [])
  );

  useEffect(() => {
    setTemplatePair(pickTemplatePair(isSignedIn ? SIGNED_IN_TEMPLATES : GUEST_TEMPLATES, []));
  }, [isSignedIn]);

  // 音声認識の結果を処理
  const handleRecognitionResult = useCallback(
    (event: SpeechRecognitionEvent) => {
      const text = event.results[0][0].transcript;
      setUserMessage(text);
      if (event.results[0].isFinal) {
        onSend(text);
      }
    },
    [onSend]
  );

  const handleRecognitionEnd = useCallback(() => setIsMicRecording(false), []);

  const handleClickMic = useCallback(() => {
    if (isMicRecording) {
      speechRecognition?.abort();
      setIsMicRecording(false);
      return;
    }
    speechRecognition?.start();
    setIsMicRecording(true);
  }, [isMicRecording, speechRecognition]);

  const handleSend = useCallback(() => {
    const text = userMessage.trim();
    if (!text || isChatProcessing) return;
    onSend(text);
  }, [userMessage, isChatProcessing, onSend]);

  const handleTemplateClick = useCallback((text: string) => {
    if (isChatProcessing) return;
    onSend(text);
    setTemplatePair(prev => pickTemplatePair(templatePool, prev));
  }, [isChatProcessing, onSend, templatePool]);

  const handleGiftSend = useCallback(() => {
    const text = giftMessage.trim();
    if (!text || isGiftProcessing) return;
    onGiftSend?.(text);
    setGiftMessage("");
  }, [giftMessage, isGiftProcessing, onGiftSend]);

  useEffect(() => {
    const SpeechRecognition =
      window.webkitSpeechRecognition || window.SpeechRecognition;
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.lang = lang === "ja" ? "ja-JP" : "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.addEventListener("result", handleRecognitionResult);
    recognition.addEventListener("end", handleRecognitionEnd);
    setSpeechRecognition(recognition);
    return () => {
      recognition.removeEventListener("result", handleRecognitionResult);
      recognition.removeEventListener("end", handleRecognitionEnd);
    };
  }, [lang, handleRecognitionResult, handleRecognitionEnd]);

  // 返答生成が終わったら入力欄をクリア
  useEffect(() => {
    if (!isChatProcessing) setUserMessage("");
  }, [isChatProcessing]);

  return (
    <div className="room-bottom">
      <AssistantBubble message={assistantMessage} lang={lang} isSpeaking={isSpeaking} showTrigger={bubbleTrigger} />
      <section className={`ui-card animate-rise ${isGiftMode ? "ui-card--gift" : ""}`}>
        <header className="ui-row" style={{ justifyContent: "space-between", minHeight: 24 }}>
          <span className="ui-meta" style={{ color: isGiftMode ? "var(--blush-ink)" : "var(--ink-2)", fontWeight: 500 }}>
            {isGiftMode ? l.giftLabel : l.chatLabel}
          </span>
          {isGiftMode && (
            <div style={{ position: "relative" }}>
              <button
                type="button"
                className="ui ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm"
                onClick={() => setShowGiftInfo(v => !v)}
                aria-label={l.giftInfo}
                aria-expanded={showGiftInfo}
                title={l.giftInfo}
              >
                <Icon name="info" />
              </button>
              {showGiftInfo && (
                <div className="ui-tooltip" style={{ top: 36, right: 0 }}>{l.giftTooltip}</div>
              )}
            </div>
          )}
        </header>

        {isInvitationMode ? (
          <div className="ui-row" style={{ height: 48, justifyContent: "center" }}>
            <span className="ui-presence" data-live="true" />
            <span style={{ fontSize: 15, color: "var(--ink-1)" }}>{l.welcome}</span>
          </div>
        ) : isGiftMode ? (
          <MessageComposer
            variant="gift"
            value={giftMessage}
            onChange={setGiftMessage}
            onSubmit={handleGiftSend}
            placeholder={l.giftPlaceholder}
            sendLabel={l.sendGift}
            disabled={isGiftProcessing}
            busy={isGiftProcessing}
            maxLength={GIFT_MAX_CHARS}
          />
        ) : greetingMode ? (
          <button
            type="button"
            className="ui ui-btn ui-btn--primary ui-btn--lg ui-btn--block"
            onClick={onGreeting}
            disabled={isChatProcessing}
            style={{ fontSize: 17 }}
          >
            {greetingMode === 'tadaima' ? l.tadaima
              : greetingMode === 'konnichiwa' ? l.konnichiwa
              : l.hajimemashite}
          </button>
        ) : quotaExceeded ? (
          <div className="flex flex-col" style={{ gap: 4 }} role="status">
            <div className="ui-row" style={{ color: "var(--danger)", fontSize: 14, fontWeight: 500 }}>
              <Icon name="alert" />
              {l.roomFullTitle}
            </div>
            <p className="ui-meta" style={{ margin: 0, fontSize: 13, lineHeight: 1.6, paddingLeft: 24 }}>{l.roomFullMsg}</p>
          </div>
        ) : !isSignedIn && guestTurnCount >= 3 ? (
          <div className="flex flex-col items-center" style={{ gap: 8 }}>
            <p className="ui-meta" style={{ margin: 0, fontSize: 13, color: "var(--ink-2)" }}>{l.signInPrompt}</p>
            <button type="button" className="ui ui-btn ui-btn--primary ui-btn--lg ui-btn--block" onClick={onRequestSignIn}>
              {l.signInBtn}
            </button>
          </div>
        ) : (
          <div className="flex flex-col" style={{ gap: 8 }}>
            <MessageComposer
              value={userMessage}
              onChange={setUserMessage}
              onSubmit={handleSend}
              placeholder={l.placeholder}
              sendLabel={l.send}
              disabled={isChatProcessing}
              busy={isChatProcessing}
            />
            <Suggestions
              label={l.suggest}
              items={templatePair.map(idx => templatePool[idx][lang])}
              onPick={handleTemplateClick}
              disabled={isChatProcessing}
            />
          </div>
        )}
      </section>
    </div>
  );
}
