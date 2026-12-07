import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { sendGAEvent } from "@next/third-parties/google";
import Head from "next/head";
import VrmViewer from "@/components/vrmViewer";
import { ViewerContext } from "@/features/vrmViewer/viewerContext";
import {
  Message,
  textsToScreenplay,
} from "@/features/messages/messages";
import type { AnyExpressionKey } from "@/features/emoteController/expressionController";
import { speakCharacter } from "@/features/messages/speakCharacter";
import { SYSTEM_PROMPT } from "@/features/constants/systemPromptConstants";
import { KoeiroParam, DEFAULT_PARAM } from "@/features/constants/koeiroParam";
import { getGeminiResponseStream } from "@/features/chat/geminiChat";
import { ChatView } from "@/components/chatView";
import { GetStaticProps } from "next";
import { useRouter } from "next/router";
import { serverSideTranslations } from "next-i18next/serverSideTranslations";
import { useTranslation } from "next-i18next";
import { BackgroundPosts } from "@/components/backgroundPosts";
import { GiftDecor } from "@/components/room/GiftDecor";
import { TopBar } from "@/components/room/TopBar";
import { DoorScene } from "@/components/room/DoorScene";
import { LandingPanel } from "@/components/room/LandingPanel";
import { ThinkingIndicator } from "@/components/room/ThinkingIndicator";
import { SignInDialog } from "@/components/room/SignInDialog";
import { WelcomeDialog } from "@/components/room/WelcomeDialog";
import { QuotaNotice } from "@/components/room/QuotaNotice";
import { PolicyDialog } from "@/components/room/PolicyDialog";
import { DiagnosisPanel } from "@/components/room/DiagnosisPanel";
import { MyPageDialog, DEFAULT_MY_PAGE_FORM, type MyPageForm } from "@/components/room/MyPageDialog";
import type { DiagnosisResult } from "@/pages/api/fortune";
import { fetchAudio, fetchAudioUrl } from "@/features/messages/speakCharacter";
import { parseLanguageContent, stripEmotionTags } from "@/utils/languageParser";
import { getJSTHour } from "@/utils/timeBasedBackground";
import { ConvHistoryPanel } from "@/components/ConvHistoryPanel";
import { HelpModal } from "@/components/HelpModal";
import { MOTION_URLS, getRandomClickMotion } from "@/features/vrmViewer/motionConfig";
import UtilityBubble, { CrayonFilterDef } from "@/components/UtilityBubble";
import { GUEST_TEMPLATES, SIGNED_IN_TEMPLATES, pickTemplatePair } from "@/data/templateMessages";
import { useTtsKeepAlive } from "@/features/tts/useTtsKeepAlive";
import { useVoicevoxKeepAlive } from "@/features/voicevox/useVoicevoxKeepAlive";
import { consumeDidHint, markAutoSignInAttempted, shouldAutoSignIn } from "@/features/auth/ssoHint";
import {
  establishRoomSession,
  fetchRoomSession,
  clearRoomSession,
  shouldRetryReauth,
  markReauthAttempted,
} from "@/features/auth/roomSession";

function getInteractEmoji(utilities: Record<string, number>, energy: number): string {
  const entries = Object.entries(utilities);
  if (entries.length === 0) return '🌸';
  const dominant = entries.sort((a, b) => b[1] - a[1])[0][0];
  const map: Record<string, [string, string]> = {
    FreeTime: ['🎮', '🐕'], Relax: ['🥰', '☕️'],
    Study: ['📚', '✍️'], WakeUp: ['☀️', '🌅'], Sleep: ['😴', '😪'],
  };
  const [hi, lo] = map[dominant] ?? ['✨', '🌸'];
  return energy >= 50 ? hi : lo;
}

type AnswerItem = { question: string; answer: string };
type Phase = "door" | "landing" | "chat";
type DiagnosisModalState = "hidden" | "name" | "questions" | "loading" | "result";
type GreetingMode = 'tadaima' | 'konnichiwa' | 'hajimemashite' | null;

const LANG_DIRECTIVE =
  "\n\n# Response Format Rules (CRITICAL — MUST FOLLOW EXACTLY)\n" +
  "You MUST always respond with BOTH a Japanese block AND an English block in this exact format:\n" +
  "[ja][emotion]日本語の返答[en][emotion]English reply\n\n" +
  "Rules:\n" +
  "- [ja] block: Write in Japanese. Casual tone. Endings like 「～だよ」「～だね」「～よ」. No formal language.\n" +
  "- [en] block: Write in English. Casual, warm, friendly tone.\n" +
  "- Emotion tag: Must be one of [halfHappy], [neutral], [sad], [angry], [relaxed]. Place it immediately after [ja] or [en].\n" +
  "- Both blocks must be concise: 2-3 sentences max, under 200 characters each.\n" +
  "- NEVER use markdown formatting (**, *, bullet lists). Plain text only.\n" +
  "- NEVER summarize or recap past conversation history. Focus on natural back-and-forth.\n\n" +
  "Example output:\n" +
  "[ja][halfHappy]元気いっぱいだよ！そっちはどう？[en][halfHappy]I'm doing great! How about you?";


// OAuthSession 型は @atproto/oauth-client の exports 解決問題で直接 import できないため
// BrowserOAuthClient.init() の戻り値から導出する
type BskyOAuthClient = import('@atproto/oauth-client-browser').BrowserOAuthClient;
type BskySession = NonNullable<Awaited<ReturnType<BskyOAuthClient['init']>>>['session'];

export default function MainHome() {

  const { viewer } = useContext(ViewerContext);
  const { t } = useTranslation();
  const router = useRouter();
  const lang = (router.locale === "ja" ? "ja" : "en") as "ja" | "en";

  const switchLocale = useCallback((l: "ja" | "en") => {
    router.push(router.pathname, router.asPath, { locale: l });
  }, [router]);

  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      const next = !prev;
      localStorage.setItem('chatVRM_muted', String(next));
      viewer.setMuted(next);
      return next;
    });
  }, [viewer]);

  const toggleFpsCap = useCallback(() => {
    setIsFpsCapped(prev => {
      const next = !prev;
      localStorage.setItem('chatVRM_fpsCapped', String(next));
      viewer.setFpsCap(next);
      return next;
    });
  }, [viewer]);

  // --- chat state (preserved from original) ---
  const [systemPrompt] = useState(SYSTEM_PROMPT);
  const [userName, setUserName] = useState("");
  const [koeiromapKey] = useState("");
  const [koeiroParam, setKoeiroParam] = useState<KoeiroParam>(DEFAULT_PARAM);
  const [chatProcessing, setChatProcessing] = useState(false);
  const [chatLog, setChatLog] = useState<Message[]>([]);
  const [assistantMessage, setAssistantMessage] = useState("");
  const [showPolicy, setShowPolicy] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [isInvitationMode, setIsInvitationMode] = useState(false);

  // --- new state ---
  const [phase, setPhase] = useState<Phase>("landing");
  const [fortune, setFortune] = useState<DiagnosisResult | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true); // OAuth init 解決まで true
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isWaitingForVoice, setIsWaitingForVoice] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<{ textJa: string; textEn: string } | null>(null);
  const [inviteTexts, setInviteTexts] = useState<{ textJa: string; textEn: string } | null>(null);
  const [isFetchingMood, setIsFetchingMood] = useState(false);
  const [prefetchedMood, setPrefetchedMood] = useState<{ mood: string; mood_en: string; status: string; energy: number; utilities: Record<string, number> } | null>(null);
  type BubbleState = 'hidden' | 'visible' | 'celebrating';
  const [bubbleState, setBubbleState] = useState<BubbleState>('hidden');
  const [bubblePartyEnabled, setBubblePartyEnabled] = useState(false);
  const [bubbleEmoji, setBubbleEmoji] = useState('🌸');
  const [bubblePos, setBubblePos] = useState<{ x: number; y: number } | null>(null);
  const [displayedMoodContext, setDisplayedMoodContext] = useState<{ moodJa: string; moodEn: string; emotionTag: string } | null>(null);
  const [bubbleTrigger, setBubbleTrigger] = useState(0);
  const [isGiftMode, setIsGiftMode] = useState(false);
  const [isGiftProcessing, setIsGiftProcessing] = useState(false);
  const [isMyPageOpen, setIsMyPageOpen] = useState(false);
  const [myPageData, setMyPageData] = useState<any>(null);
  const [myPageLoading, setMyPageLoading] = useState(false);
  const [myPageSaving, setMyPageSaving] = useState(false);
  const [myPageForm, setMyPageForm] = useState<MyPageForm>(DEFAULT_MY_PAGE_FORM);
  const [showHelp, setShowHelp] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFpsCapped, setIsFpsCapped] = useState(true);
  const [doorAnimating, setDoorAnimating] = useState(false);

  // 主系 Irodori の接続確認と、予備の VOICEVOX（Tunnel のアイドル切断対策）の両方を温めておく
  useTtsKeepAlive();
  useVoicevoxKeepAlive();

  useEffect(() => {
    setIsMuted(localStorage.getItem('chatVRM_muted') === 'true');
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('chatVRM_fpsCapped');
    const capped = saved === null ? true : saved === 'true';
    setIsFpsCapped(capped);
    viewer.setFpsCap(capped);
  }, [viewer]);
  const [showSignInModal, setShowSignInModal] = useState(false);
  const [diagnosisModalState, setDiagnosisModalState] = useState<DiagnosisModalState>("hidden");
  const [diagnosisNameInput, setDiagnosisNameInput] = useState("");
  const [guestTurnCount, setGuestTurnCount] = useState(0);
  const [landingMessage, setLandingMessage] = useState("");
  const [landingTemplatePair, setLandingTemplatePair] = useState<[number, number]>(() =>
    pickTemplatePair(GUEST_TEMPLATES, [])
  );
  const [greetingMode, setGreetingMode] = useState<GreetingMode>(null);
  const [isGreetingModeReady, setIsGreetingModeReady] = useState(false);
  const [regularLevel, setRegularLevel] = useState(0);
  const greetingElapsedMsRef = useRef<number | null>(null);
  const lastVisibilityCheckRef = useRef<number>(0);    // 最後に再チェックした時刻
  const hiddenSinceRef = useRef<number | null>(null);  // タブが最後に非表示になった時刻
  const pendingFirstMessageRef = useRef<string | null>(null);
  const prefetchedMoodAudioRef = useRef<Promise<ArrayBuffer | null>>(Promise.resolve(null));
  const pendingAudioRef = useRef<Promise<ArrayBuffer | null>>(Promise.resolve(null));
  const questionAbortRef = useRef<AbortController | null>(null);
  // OAuth クライアントをマウント時に事前ロードして signInRedirect がすぐ呼べるようにする
  const bskyClientRef = useRef<BskyOAuthClient | null>(null);
  // サインアウト時に session.signOut() を呼ぶため OAuthSession を保持
  const bskySessionRef = useRef<BskySession | null>(null);

  // OGP base URL
  const BASE_URL =
    process.env.NEXT_PUBLIC_BASE_URL ?? "https://room.bot-tan.com";

  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  // Check rate limit status on page load (without incrementing)
  useEffect(() => {
    fetch("/api/quota")
      .then(async (res) => {
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(`API failed (Status ${res.status}): ${errBody.error || 'Unknown'}`);
        }
        return res.json();
      })
      .then((data) => {
        if (data && !data.allowed) {
          console.warn(`[Page Load] Quota limit already reached: ${data.count}/${data.limit}`);
          setQuotaExceeded(true);
        }
      })
      .catch((err) => {
        console.error("Failed to check quota on load:", err);
      });
  }, []);

  /**
   * 現在時刻から時間帯別の表情キーを返すヸルパー関数。
   * 05:00【10:59 → morningFace（朗か落ち着いた朝）
   * 11:00【16:59 → afternoonFace（元気な昼）
   * 17:00【20:59 → eveningFace（リラックスした夕方）
   * 21:00【04:59 → nightFace（眠そうな夜）
   */
  const getTimeBasedExpression = useCallback((): AnyExpressionKey => {
    const hour = getJSTHour();
    if (hour >= 5 && hour < 11) return 'morningFace';
    if (hour >= 11 && hour < 17) return 'afternoonFace';
    if (hour >= 17 && hour < 21) return 'eveningFace';
    return 'nightFace';
  }, []);

  /**
   * VRM Viewerの準備完了（isReady）を検知して、
   * landing フェーズの時間帯別表情を適用する。
   * Viewerの初期化には数秒かかるため、ポーリングで待機する。
   */
  useEffect(() => {
    if (phase !== 'landing') return;
    const interval = setInterval(() => {
      if (viewer.isReady) {
        clearInterval(interval);
        const expr = getTimeBasedExpression();
        console.log(`[TimeExpression] Applying ${expr} (hour: ${new Date().getHours()})`);
        viewer.model?.emoteController?.playEmotion(expr);
        viewer.setMuted(isMuted);
      }
    }, 200);
    return () => clearInterval(interval);
    // viewer オブジェクトは参照が安定しているので phase と isMuted の変化のみ監視
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, isMuted]);

  // pendingInvite がセットされた瞬間にチャットと同じパイプラインで音声を先読み
  useEffect(() => {
    if (!pendingInvite) return;
    const talks = textsToScreenplay([`[neutral]${pendingInvite.textJa}`], koeiroParam);
    pendingAudioRef.current = fetchAudio(talks[0].talk, koeiromapKey).catch(() => null);
  // koeiroParam/koeiromapKey は起動時に確定するため pendingInvite のみ監視
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingInvite]);

  // prefetchedMood がセットされた瞬間に音声を先読み
  useEffect(() => {
    if (!prefetchedMood) return;
    const talks = textsToScreenplay([`[neutral]${prefetchedMood.mood}`], koeiroParam);
    prefetchedMoodAudioRef.current = fetchAudio(talks[0].talk, koeiromapKey).catch(() => null);
  // koeiroParam/koeiromapKey は起動時に確定するため prefetchedMood のみ監視
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefetchedMood]);

  // UtilityBubble: bubbleState が visible/celebrating の間 head スクリーン座標を10Hzで更新
  useEffect(() => {
    if (bubbleState === 'hidden') return;
    const update = () => {
      const pos = viewer.getHeadScreenPosition();
      if (pos) setBubblePos(pos);
    };
    update();
    const id = setInterval(update, 100);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubbleState, viewer]);

  // inviteTexts + lang が変わるたびにチャットバブルを更新（ダイアログ外でも反映）
  useEffect(() => {
    if (!inviteTexts) return;
    setAssistantMessage(lang === "ja" ? inviteTexts.textJa : inviteTexts.textEn);
  }, [lang, inviteTexts]);

  // displayedMoodContext + lang が変わるたびにムード吹き出しを更新（inviteTexts パターンと同様）
  useEffect(() => {
    if (!displayedMoodContext) return;
    const text = lang === 'en' && displayedMoodContext.moodEn
      ? displayedMoodContext.moodEn
      : displayedMoodContext.moodJa;
    setAssistantMessage(`${displayedMoodContext.emotionTag}${text}`);
  }, [lang, displayedMoodContext]);

  /**
   * DiagnosisFormの質問切り替え時に呼ばれる。
   * 引数の expressionKey をそのまま playEmotion に渡す。
   */
  const handleQuestionExpression = useCallback((expressionKey: string) => {
    if (viewer.isReady) {
      console.log(`[QuestionExpression] Applying ${expressionKey}`);
      viewer.model?.emoteController?.playEmotion(expressionKey as AnyExpressionKey);
    }
  }, [viewer]);

  // DBから気分を取得してプリフェッチ状態を更新する関数
  const triggerMoodPrefetch = useCallback(async () => {
    try {
      const res = await fetch("/api/mood");
      if (res.ok) {
        const data = await res.json();
        setPrefetchedMood({ mood: data.mood, mood_en: data.mood_en ?? '', status: data.status, energy: data.energy ?? 100, utilities: data.utilities ?? {} });
      }
    } catch (e) {
      console.error("[Mood Prefetch Error]:", e);
    }
  }, []);

  // Restore persisted settings + OAuth client pre-load
  useEffect(() => {
    // 初期の気分プリフェッチを実行
    triggerMoodPrefetch();

    const storedName = window.localStorage.getItem("chatVRM_userName");
    if (storedName) setUserName(storedName);

    const storedKoeiro = window.localStorage.getItem("chatVRMParams");
    if (storedKoeiro) {
      const p = JSON.parse(storedKoeiro);
      if (p.koeiroParam) setKoeiroParam(p.koeiroParam);
    }

    // Nagi など姉妹アプリからの ?did= ヒントは、サインイン済みかどうかに関わらず
    // ここで URL から取り除いておく（残しておくと共有・リロードで再試行してしまう）。
    const didHint = consumeDidHint();

    // OAuth クライアントを事前ロード + init() を呼ぶ
    import('@/features/auth/bskyOAuth')
      .then(({ getBskyOAuthClient }) => {
        const client = getBskyOAuthClient(); // 同期・シングルトン
        bskyClientRef.current = client;
        return client.init();
      })
      .then(async (result) => {
        // 身元の出所は2つある:
        //   a) このブラウザの OAuth セッション（お部屋に直接来た人）
        //   b) Nagi から SSO チケットで張られたサーバ cookie（OAuth セッションを持たない）
        // (a) の場合はサーバ cookie も確立しておく。API ルートは cookie しか見ないため。
        const oauthSession = result?.session ?? null;
        if (oauthSession) {
          const established = await establishRoomSession(oauthSession);
          if (!established.ok) {
            // rpc スコープを追加する前に認可した利用者はここで失敗する。
            // このまま進めるとサインイン済みに見えて API が全て 401 になるので、
            // 一度だけ認可し直してもらう。
            //
            // 再認可を試すのは「スコープが足りない」と分かっているときだけ。
            // スコープはあるのに失敗した場合は認可し直しても直らないので、
            // ここでリダイレクトを繰り返さない。
            if (
              established.reason === 'missing_scope' &&
              shouldRetryReauth() &&
              bskyClientRef.current
            ) {
              markReauthAttempted();
              await bskyClientRef.current
                .signInRedirect(oauthSession.did, { state: oauthSession.did })
                .catch((err: unknown) => console.error('[roomSession] reauth failed:', err));
              return;
            }
            // 再認可しても駄目なら、サインイン済みを装わずサインアウト状態に落とす。
            console.error('[roomSession] could not establish a server session; signing out');
            await clearRoomSession();
            setPhase('door');
            setIsAuthChecking(false);
            return;
          }
        }
        const did = oauthSession?.did ?? (await fetchRoomSession());

        if (did) {
          // SSO 経路には OAuth セッションが無いので、DID だけを持つ最小の代替を置く。
          // 以降の参照は did しか使わない。
          bskySessionRef.current = oauthSession ?? ({ did } as typeof bskySessionRef.current);
          const fallback =
            result && 'state' in result && typeof result.state === 'string' && result.state
              ? result.state.replace(/^@/, '')
              : did;
          setUserName(fallback);
          window.localStorage.setItem('chatVRM_userName', fallback);
          window.localStorage.setItem('bsky_handle', fallback);
          setIsSignedIn(true);
          setPhase('chat');
          setIsAuthChecking(false);

          // データベース同期処理
          (async () => {
            try {

              // 1. 来訪記録の更新（await してグリーティング判定用 previousVisitAt を取得）
              // 2. お迎えメッセージの取得（独立して並列実行）
              let inviteHasInvite = false;

              const [visitData] = await Promise.all([
                fetch('/api/visit/', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({}),
                }).then(r => r.json()).catch(err => { console.error('[visit API error]:', err); return null; }),

                fetch('/api/get-invite/')
                  .then(async (inviteRes) => {
                    if (!inviteRes.ok) {
                      const errBody = await inviteRes.json().catch(() => ({}));
                      console.error('[get-invite error status]:', inviteRes.status, 'Reason:', errBody.reason || errBody.message || 'Unknown');
                      return;
                    }
                    const inviteData = await inviteRes.json();
                    if (inviteData && inviteData.hasInvite) {
                      inviteHasInvite = true;
                      setIsInvitationMode(true);
                      setInviteTexts({ textJa: inviteData.textJa, textEn: inviteData.textEn });
                      setPendingInvite(inviteData);
                    }
                  })
                  .catch(err => console.error('[get-invite API error]:', err)),
              ]);

              // elapsedMs はサーバー側で UTC 基準に計算済み（クライアントのタイムゾーン影響なし）
              const elapsedMs: number | null = visitData?.elapsedMs ?? null;

              const historyRes = await fetch('/api/history');
              if (!historyRes.ok) {
                const errBody = await historyRes.json().catch(() => ({}));
                console.error('[history API error status]:', historyRes.status, 'Reason:', errBody.reason || errBody.message || 'Unknown');
                throw new Error(`Failed to fetch history API: ${errBody.reason || errBody.message || 'Unknown'}`);
              }
              const historyData = await historyRes.json();

              // グリーティングモード決定（招待がある場合はスキップ）
              if (!inviteHasInvite) {
                if (elapsedMs !== null && elapsedMs >= 60 * 60 * 1000) {
                  greetingElapsedMsRef.current = elapsedMs;
                  setGreetingMode('tadaima');
                } else if (elapsedMs === null && historyData.isFollower) {
                  setGreetingMode('konnichiwa');
                } else if (elapsedMs === null && !historyData.isFollower) {
                  setGreetingMode('hajimemashite');
                }
              }

              setRegularLevel(historyData.regular_level ?? 0);

              if (historyData.isFollower) {
                let currentHistory = historyData.conv_history || [];

                // ローカルストレージに未保存の診断結果があるか確認
                const pendingAnswersStr = window.localStorage.getItem('pending_diagnosis_answers');
                const pendingResultStr = window.localStorage.getItem('pending_diagnosis_result');
                const pendingLangStr = window.localStorage.getItem('pending_diagnosis_lang') || 'ja';

                if (pendingAnswersStr && pendingResultStr) {
                  const pendingAnswers = JSON.parse(pendingAnswersStr);
                  const pendingResult = JSON.parse(pendingResultStr);

                  // 3つの回答を綺麗に1つに整形
                  const userText = pendingAnswers
                    .map((a: AnswerItem, i: number) => `質問${i + 1}: ${a.question}\n回答${i + 1}: ${a.answer}`)
                    .join('\n\n');

                  // ローカルストレージの言語に応じた診断結果テキストにプレフィックスを付与して保存
                  const baseModelText = pendingLangStr === 'en' ? pendingResult.analysis_en : pendingResult.analysis_ja;
                  const modelText = pendingLangStr === 'en' ? `Diagnosis Result: ${baseModelText}` : `診断結果：${baseModelText}`;

                  const newPairs = [
                    {
                      role: 'user',
                      parts: [{ text: userText }]
                    },
                    {
                      role: 'model',
                      parts: [{ text: modelText }]
                    }
                  ];

                  const updatedHistory = [...currentHistory, ...newPairs];

                  // データベースの更新
                  const saveRes = await fetch('/api/history', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ conv_history: updatedHistory }),
                  });

                  if (saveRes.ok) {
                    currentHistory = updatedHistory;
                    // 保存に成功したらローカルストレージの一時データをクリア
                    window.localStorage.removeItem('pending_diagnosis_answers');
                    window.localStorage.removeItem('pending_diagnosis_result');
                    window.localStorage.removeItem('pending_diagnosis_lang');
                  } else {
                    console.error('Failed to save updated history to DB');
                  }
                }

                // チャット履歴（chatLog）にロードして画面に表示
                const mappedLog: Message[] = currentHistory.map((msg: any) => ({
                  role: (msg.role === 'model' ? 'assistant' : 'user') as "user" | "assistant",
                  content: msg.parts?.[0]?.text || '',
                }));
                setChatLog(mappedLog);

              }
              setIsGreetingModeReady(true);
            } catch (err) {
              console.error('[History synchronization error]:', err);
              setIsGreetingModeReady(true);
            }
          })();

          // サインイン前の言語を復元する
          const storedLang = window.localStorage.getItem('pre_signin_lang');
          if (storedLang) {
            window.localStorage.removeItem('pre_signin_lang');
            const currentLocale = routerRef.current.locale;
            if (storedLang !== currentLocale) {
              routerRef.current.push(
                routerRef.current.pathname,
                routerRef.current.asPath,
                { locale: storedLang }
              );
            }
          }

          // プロフィール名（displayName 優先）を非同期取得して上書き
          fetch(
            `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`
          )
            .then((r: Response) => r.json())
            .then((p: { displayName?: string; handle?: string }) => {
              const name = p.displayName?.trim() || p.handle || fallback;
              setUserName(name);
              window.localStorage.setItem('chatVRM_userName', name);
              window.localStorage.setItem('bsky_handle', name);
            })
            .catch((e: unknown) => console.error('[bsky getProfile]', e));
        } else {
          // セッションなし = OAuth トークン失効 → stale な localStorage を削除してサインアウト状態に戻す
          window.localStorage.removeItem("bsky_handle");
          window.localStorage.removeItem("chatVRM_userName");

          // Nagi から ?did= 付きで来た場合はハンドル入力を飛ばして OAuth を開始する。
          // did はヒントに過ぎず、認証は OAuth 自身が担保する。
          const client = bskyClientRef.current;
          if (didHint && client && shouldAutoSignIn(didHint)) {
            markAutoSignInAttempted(didHint);
            client
              .signInRedirect(didHint, { state: didHint })
              .catch((err: unknown) => {
                console.error('[ssoHint] auto sign-in failed:', err);
                setPhase("door");
                setIsAuthChecking(false);
              });
            // リダイレクトが走るので door を出さずに抜ける
            return;
          }

          const doorOpened = window.localStorage.getItem("doorOpened");
          const justSignedOut = window.sessionStorage.getItem("justSignedOut");
          if (!doorOpened && !justSignedOut) {
            setPhase("door");
          }
          setIsAuthChecking(false);
        }
      })
      .catch((e: unknown) => {
        if (e instanceof Error && e.message.includes('Redirecting')) return;
        console.error('[Bluesky OAuth init]', e);
        // catch でもセッション取得失敗 = stale な localStorage を削除してサインアウト状態に戻す
        window.localStorage.removeItem("bsky_handle");
        window.localStorage.removeItem("chatVRM_userName");
        const doorOpened = window.localStorage.getItem("doorOpened");
        const justSignedOut = window.sessionStorage.getItem("justSignedOut");
        if (!doorOpened && !justSignedOut) {
          setPhase("door");
        }
        setIsAuthChecking(false);
      });
  }, []);

  // タブがバックグラウンドから復帰した際、/api/visit を再実行して
  // 新しい elapsedMs を取得し、'tadaima' 判定を再評価する
  // （マウント時の判定は1回限りのため、長時間バックグラウンドに置いたまま
  //   復帰しても再判定されずリロードが必要、という不具合への対処）
  useEffect(() => {
    const MIN_HIDDEN_MS = 60 * 60 * 1000;          // 1時間以上隠れていた場合のみ再チェック
    const MIN_RECHECK_INTERVAL_MS = 5 * 60 * 1000; // 再チェックの最小間隔（5分）

    const handleVisibilityChange = async () => {
      if (document.hidden) {
        hiddenSinceRef.current = Date.now();
        return;
      }

      const now = Date.now();

      // サインイン済み・セッションあり・初期グリーティング判定完了・
      // 既に挨拶モードが立っていない・招待モードでない・チャット処理中でない場合のみ
      if (!isSignedIn || !bskySessionRef.current) return;
      if (!isGreetingModeReady || greetingMode !== null) return;
      if (isInvitationMode) return;
      if (chatProcessing) return;

      const hiddenSince = hiddenSinceRef.current;
      if (hiddenSince === null || (now - hiddenSince) < MIN_HIDDEN_MS) return;
      if ((now - lastVisibilityCheckRef.current) < MIN_RECHECK_INTERVAL_MS) return;

      // ガードを通過 → タイムスタンプを更新（awaitの前に行い、競合を防ぐ）
      lastVisibilityCheckRef.current = now;
      hiddenSinceRef.current = null;

      try {
        const did = bskySessionRef.current?.did;
        if (!did) return;

        const visitRes = await fetch('/api/visit/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        });

        if (!visitRes.ok) return; // 429やエラーは静かに無視（バックグラウンドの機会的チェックのため）

        const visitData = await visitRes.json();
        const elapsedMs: number | null = visitData?.elapsedMs ?? null;

        // 'tadaima' のみ再評価する（konnichiwa/hajimemashite は elapsedMs === null
        // ＝初回来訪時のみのモードで、初回来訪でDBレコードが作られた後は再現しない）
        if (elapsedMs !== null && elapsedMs >= 60 * 60 * 1000) {
          greetingElapsedMsRef.current = elapsedMs;
          setGreetingMode('tadaima');
        }
      } catch (err) {
        console.error('[visibilitychange tadaima recheck error]:', err);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isSignedIn, isGreetingModeReady, greetingMode, isInvitationMode, chatProcessing]);

  // 質問専用スピーカー: キューを使わず直接再生。新しい呼び出しで前の音声を中断する
  const speakQuestion = useCallback(async (text: string) => {
    questionAbortRef.current?.abort();
    const controller = new AbortController();
    questionAbortRef.current = controller;

    try {
      const talks = textsToScreenplay([`[neutral]${text}`], koeiroParam);
      const url = await fetchAudioUrl(talks[0].talk, koeiromapKey).catch(() => null);
      if (controller.signal.aborted || !url) return;

      // MP3をダウンロード → バッファで渡す
      const res = await fetch(url);
      if (controller.signal.aborted) return;
      const buffer = await res.arrayBuffer();
      if (controller.signal.aborted) return;

      viewer.model?.stopSpeak();
      await viewer.model?.speak(buffer, talks[0]);
    } catch (e) {
      if (!controller.signal.aborted) console.error('Question TTS error:', e);
    }
  }, [koeiroParam, koeiromapKey, viewer]);


  const safeSpeak = useCallback((
    text: string,
    onStart?: () => void,
    onComplete?: () => void,
    onReject?: () => void
  ) => {
    try {
      const talks = textsToScreenplay([text], koeiroParam);
      const p = speakCharacter(talks[0], viewer, koeiromapKey, onStart, onComplete, onReject);
      Promise.resolve(p).catch((e) => {
        console.error('TTS error:', e);
        onReject?.();
      });
    } catch (e) {
      console.error('TTS error:', e);
      onReject?.();
    }
  }, [koeiroParam, viewer, koeiromapKey]);

  const handlePlayWelcomeVoice = useCallback(async () => {
    if (!pendingInvite || !viewer.isReady) return;
    // お誘いボタン押下インタラクション: +10 (fire-and-forget)
    const inviteDid = bskySessionRef.current?.did;
    if (inviteDid) {
      fetch('/api/interact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 10 }),
      }).catch(() => {});
    }
    const { textJa } = pendingInvite;

    const closeDialog = () => {
      setPendingInvite(null);
      setIsInvitationMode(false);
    };

    const inviteEmoji = prefetchedMood ? getInteractEmoji(prefetchedMood.utilities, prefetchedMood.energy) : '🌸';
    try {
      viewer.pauseHeadTracking(2000);
      viewer.playVrmaMotion(MOTION_URLS.invitation);
      setIsSpeaking(true);
      const talks = textsToScreenplay([`[neutral]${textJa}`], koeiroParam);
      // ダイアログ表示中に先読みしておいた音声を待つ（完了済みなら即返る）
      const audioBuffer = await pendingAudioRef.current;
      if (!audioBuffer) throw new Error('Audio not available');
      viewer.model?.stopSpeak();
      // onStart: 再生開始と同時にダイアログを閉じる + 吹き出し表示
      await viewer.model?.speak(audioBuffer, talks[0], () => {
        closeDialog();
        setBubbleEmoji(inviteEmoji);
        setBubbleState('visible');
      });
      // ハートパーティクルと😍はenergy増加時（サインイン時）のみ
      setBubblePartyEnabled(!!inviteDid);
      setBubbleState('celebrating');
    } catch (err) {
      console.error('[Welcome audio playback error]:', err);
      closeDialog();
    } finally {
      setIsSpeaking(false);
    }
  }, [pendingInvite, viewer, koeiroParam, prefetchedMood]);

  const handleGuestStart = useCallback(() => {
    setUserName(lang === "ja" ? "ユーザーさん" : "User");
    setPhase("chat");
    setDisplayedMoodContext(null);
    setAssistantMessage("");
  }, [lang]);

  const handleLandingSubmit = useCallback((text: string) => {
    if (!text.trim()) return;
    setUserName(lang === "ja" ? "ユーザーさん" : "User");
    pendingFirstMessageRef.current = text.trim();
    setLandingMessage("");
    setIsGreetingModeReady(true);
    setPhase("chat");
    setDisplayedMoodContext(null);
    setAssistantMessage("");
  }, [lang]);

  const handleLandingTemplateClick = useCallback((text: string) => {
    const pool = isSignedIn ? SIGNED_IN_TEMPLATES : GUEST_TEMPLATES;
    setLandingTemplatePair(prev => pickTemplatePair(pool, prev));
    handleLandingSubmit(text);
  }, [isSignedIn, handleLandingSubmit]);

  const handleDiagnose = useCallback(async (answers: AnswerItem[]) => {
    setIsWaitingForVoice(true);
    setDiagnosisModalState("loading");

    try {
      const res = await fetch("/api/fortune", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: diagnosisNameInput || (lang === "ja" ? "ユーザーさん" : "User"), lang, answers }),
      });
      if (res.status === 429) {
        setIsWaitingForVoice(false);
        setQuotaExceeded(true);
        return;
      }
      if (!res.ok) throw new Error("diagnosis failed");
      const data: DiagnosisResult = await res.json();

      // 診断情報を一時保存（OAuthリダイレクト後の復元用）
      window.localStorage.setItem('pending_diagnosis_answers', JSON.stringify(answers));
      window.localStorage.setItem('pending_diagnosis_lang', lang);
      window.localStorage.setItem('pending_diagnosis_result', JSON.stringify(data));

      let hasOpened = false;
      const openResult = () => {
        if (hasOpened) return;
        hasOpened = true;
        setIsWaitingForVoice(false);
        setFortune(data);
        setDiagnosisModalState("result");
        viewer.playVrmaMotion(MOTION_URLS.diagnosis);
        viewer.model?.emoteController?.playEmotion("excited");
      };

      const timeoutId = setTimeout(() => {
        console.log("[handleDiagnose] Safety timeout reached, opening fortune card");
        openResult();
      }, 20000);

      safeSpeak(
        data.analysis_ja,
        () => {
          clearTimeout(timeoutId);
          setIsSpeaking(true);
          openResult();
        },
        () => {
          setIsSpeaking(false);
          viewer.model?.emoteController?.playEmotion("gentle");
        },
        () => {
          console.warn("[handleDiagnose] TTS request rejected or failed. Opening card immediately.");
          clearTimeout(timeoutId);
          setIsSpeaking(false);
          openResult();
          viewer.model?.emoteController?.playEmotion("gentle");
        }
      );
    } catch (e) {
      console.error(e);
      setIsWaitingForVoice(false);
      setDiagnosisModalState("questions");
    }
  }, [diagnosisNameInput, lang, safeSpeak]);



  const handleSignIn = useCallback(async (handle: string) => {
    // サインイン前の言語を退避
    window.localStorage.setItem('pre_signin_lang', lang);
    sendGAEvent('event', 'login', { method: 'bluesky' });
    const { getBskyOAuthClient } = await import('@/features/auth/bskyOAuth');
    const client = bskyClientRef.current ?? getBskyOAuthClient();
    // フルページリダイレクト方式でポップアップ・BroadcastChannel 問題を回避
    // state にハンドルを渡してコールバックで復元できるようにする
    await client.signInRedirect(handle, { state: handle });
  }, [lang]);

  const handleDiagnosisComplete = useCallback(async () => {
    sendGAEvent('event', 'diagnosis_complete');
    setPhase("chat");
    setDiagnosisModalState("hidden");
    setDiagnosisNameInput("");
    setDisplayedMoodContext(null);
    setAssistantMessage("");

    const did = bskySessionRef.current?.did;
    if (isSignedIn && did) {
      try {
        const pendingAnswersStr = window.localStorage.getItem('pending_diagnosis_answers');
        const pendingResultStr = window.localStorage.getItem('pending_diagnosis_result');
        const pendingLangStr = window.localStorage.getItem('pending_diagnosis_lang') || 'ja';

        if (pendingAnswersStr && pendingResultStr) {
          const pendingAnswers = JSON.parse(pendingAnswersStr);
          const pendingResult = JSON.parse(pendingResultStr);

          // 3つの回答を綺麗に1つに整形
          const userText = pendingAnswers
            .map((a: AnswerItem, i: number) => `質問${i + 1}: ${a.question}\n回答${i + 1}: ${a.answer}`)
            .join('\n\n');

          // ローカルストレージの言語に応じた診断結果テキストにプレフィックスを付与して保存
          const baseModelText = pendingLangStr === 'en' ? pendingResult.analysis_en : pendingResult.analysis_ja;
          const modelText = pendingLangStr === 'en' ? `Diagnosis Result: ${baseModelText}` : `診断結果：${baseModelText}`;

          const newPairs = [
            {
              role: 'user',
              parts: [{ text: userText }]
            },
            {
              role: 'model',
              parts: [{ text: modelText }]
            }
          ];

          // データベース同期
          const historyRes = await fetch('/api/history');
          if (historyRes.ok) {
            const historyData = await historyRes.json();
            if (historyData.isFollower) {
              const currentHistory = historyData.conv_history || [];
              const updatedHistory = [...currentHistory, ...newPairs];

              const saveRes = await fetch('/api/history', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ conv_history: updatedHistory }),
              });

              if (saveRes.ok) {
                // 保存に成功したらチャットログを更新
                const mappedNewPairs: Message[] = newPairs.map((msg: any) => ({
                  role: (msg.role === 'model' ? 'assistant' : 'user') as "user" | "assistant",
                  content: msg.parts?.[0]?.text || '',
                }));
                setChatLog((prev) => [...prev, ...mappedNewPairs]);

                // ローカルストレージの一時データをクリア
                window.localStorage.removeItem('pending_diagnosis_answers');
                window.localStorage.removeItem('pending_diagnosis_result');
                window.localStorage.removeItem('pending_diagnosis_lang');
              } else {
                console.error('Failed to save updated history to DB in handleStartChat');
              }
            }
          }
        }
      } catch (err) {
        console.error('[Sync diagnosis in handleStartChat error]:', err);
      }
    }
  }, [isSignedIn]);

  const handleSignOut = useCallback(async () => {
    try {
      // SSO 経路で入った場合はここが最小の代替オブジェクトなので signOut を持たない。
      await bskySessionRef.current?.signOut?.();
    } catch (e) {
      console.error('[Bluesky signOut]', e);
    }
    // サーバ側の cookie も必ず落とす。これを忘れると、OAuth セッションを消しても
    // リロードで cookie からサインインし直してしまう。
    await clearRoomSession();
    bskySessionRef.current = null;
    window.sessionStorage.setItem("justSignedOut", "1");
    window.localStorage.removeItem('bsky_handle');
    window.localStorage.removeItem('chatVRM_userName');
    setIsSignedIn(false);
    setUserName('');
    setChatLog([]);
    setPhase('landing');
    setDisplayedMoodContext(null);
    setAssistantMessage("");
    setGuestTurnCount(0);
    setDiagnosisModalState("hidden");
    setDiagnosisNameInput("");
    setIsGiftMode(false);
  }, []);

  const handleDoorOpen = useCallback(() => {
    if (doorAnimating) return;
    setDoorAnimating(true);
    window.localStorage.setItem("doorOpened", "1");
    setTimeout(() => {
      setDoorAnimating(false);
      setPhase("landing");
      const text = "[happy]来てくれてありがとう！　ゆっくりしてってね";
      setAssistantMessage(text);
      setBubbleTrigger((n) => n + 1);
      setIsSpeaking(true);
      safeSpeak(
        text,
        undefined,
        () => setIsSpeaking(false),
        () => setIsSpeaking(false),
      );
    }, 900);
  }, [doorAnimating, safeSpeak]);

  /**
   * キャラクター（botたん）がクリックされた時の処理
   * 事前に裏で取得（プリフェッチ）しておいた今の気分（mood）と音声バッファを使用し、
   * 待ち時間ゼロ（遅延なし）で吹き出しの表示と音声合成での発話を開始します。
   */
  const handleCharacterClick = useCallback(async () => {
    // landing または chat フェーズ以外、および他の発話・通信処理中は動作させない（連打防止）
    if (
      (phase !== "chat" && phase !== "landing") ||
      isSpeaking ||
      chatProcessing ||
      isWaitingForVoice ||
      isFetchingMood
    ) {
      return;
    }

    // クリックインタラクション: +20 (fire-and-forget)
    sendGAEvent('event', 'character_click');
    const clickDid = bskySessionRef.current?.did;
    if (clickDid) {
      fetch('/api/interact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 20 }),
      }).catch(() => {});
    }

    // プリフェッチ済みのデータがない場合は、フォールバックとして通常取得を試みる（通常はマウント時に完了しているはず）
    if (!prefetchedMood) {
      setIsFetchingMood(true);
      try {
        const res = await fetch("/api/mood");
        if (!res.ok) throw new Error("Failed to fetch mood");
        const data = await res.json();
        setPrefetchedMood({ mood: data.mood, mood_en: data.mood_en ?? '', status: data.status, energy: data.energy ?? 100, utilities: data.utilities ?? {} });
      } catch (err) {
        console.error("[Mood Fallback Error]:", err);
      } finally {
        setIsFetchingMood(false);
      }
      return;
    }

    const { mood: moodText, mood_en: moodEnText, status: statusText } = prefetchedMood;
    const clickEmoji = getInteractEmoji(prefetchedMood.utilities, prefetchedMood.energy);

    // 状態（status）に合わせて表情を設定
    let emotionTag = "[halfHappy]";

    if (statusText === "Sleeping" || statusText === "GoodNight") {
      emotionTag = "[relaxed]";
    } else if (statusText === "Working" || statusText === "Busy") {
      emotionTag = "[neutral]";
    }

    // 表示テキストは言語に合わせて切り替え。音声は日本語TTSのため常に moodText を使用
    const displayMoodText = lang === 'en' && moodEnText ? moodEnText : moodText;
    const fullMessage = `${emotionTag}${displayMoodText}`;

    try {
      viewer.playVrmaMotion(getRandomClickMotion());
      setIsSpeaking(true);
      const talks = textsToScreenplay([`${emotionTag}${moodText}`], koeiroParam);

      // 先読みしておいた音声バッファの取得を待つ（すでに完了していれば即座に返る）
      const audioBuffer = await prefetchedMoodAudioRef.current;
      if (!audioBuffer) throw new Error("Audio buffer not available in prefetch");

      viewer.model?.stopSpeak();

      // 再生開始と同時に吹き出しを表示する
      await viewer.model?.speak(audioBuffer, talks[0], () => {
        setDisplayedMoodContext({ moodJa: moodText, moodEn: moodEnText || '', emotionTag });
        setAssistantMessage(fullMessage);
        setBubbleTrigger(t => t + 1);
        setBubbleEmoji(clickEmoji);
        setBubbleState('visible');
      });
      // ハートパーティクルと🥰はenergy増加時（サインイン時）のみ
      setBubblePartyEnabled(!!clickDid);
      setBubbleState('celebrating');
    } catch (err) {
      console.error("[Mood playback error]:", err);
      // エラー時でも吹き出しテキストは表示してあげる
      setDisplayedMoodContext({ moodJa: moodText, moodEn: moodEnText || '', emotionTag });
      setAssistantMessage(fullMessage);
      setBubbleTrigger(t => t + 1);
      // 音声なしでもバブルは表示する（800ms後にcelebrating）
      setBubbleEmoji(clickEmoji);
      setBubbleState('visible');
      setBubblePartyEnabled(!!clickDid);
      setTimeout(() => setBubbleState('celebrating'), 800);
    } finally {
      setIsSpeaking(false);
      // 次のクリックに備えて、裏で新しい気分と音声の再プリフェッチを開始しておく
      triggerMoodPrefetch();
    }
  }, [phase, isSpeaking, chatProcessing, isWaitingForVoice, prefetchedMood, koeiroParam, lang, viewer, triggerMoodPrefetch]);

  // --- なでなで ---
  // 頭をこすっている間はうっとり顔で頭を下げ（姿勢は VrmViewer/Model 側）、離したらにっこりして元気が上がる
  const patPrevEmotionRef = useRef<AnyExpressionKey | null>(null);
  const patRestoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPatRewardAtRef = useRef(0);
  const patEnabled =
    (phase === "landing" || phase === "chat") && !isSpeaking && !chatProcessing && !isWaitingForVoice;

  const handlePatStart = useCallback(() => {
    const emote = viewer.model?.emoteController;
    if (!emote) return;
    if (patRestoreTimerRef.current) {
      // にっこり中に再度なでられた場合は、なでなで前の表情を維持して戻り先にする
      clearTimeout(patRestoreTimerRef.current);
      patRestoreTimerRef.current = null;
    } else {
      patPrevEmotionRef.current = emote.currentEmotion;
    }
    emote.playEmotion("patting");
  }, [viewer]);

  const handlePatEnd = useCallback((durationMs: number) => {
    const emote = viewer.model?.emoteController;
    const restore = () => {
      patRestoreTimerRef.current = null;
      const prev = patPrevEmotionRef.current;
      patPrevEmotionRef.current = null;
      const current = viewer.model?.emoteController?.currentEmotion;
      // 途中で発話などにより表情が変わっていたら上書きしない
      if (prev && (current === "patting" || current === "nikkori")) {
        viewer.model?.emoteController?.playEmotion(prev);
      }
    };

    // 発話開始などで中断された（durationMs=0）場合は元の表情に戻すだけ
    if (!emote || durationMs <= 0) {
      restore();
      return;
    }

    emote.playEmotion("nikkori");
    patRestoreTimerRef.current = setTimeout(restore, 2500);
    sendGAEvent('event', 'character_pat', { duration_ms: Math.round(durationMs) });

    // ちゃんとなでた（1秒以上）ときだけ元気アップ: +10。連続なでなでの稼ぎ防止に30秒のクールダウン
    const now = Date.now();
    if (bskySessionRef.current?.did && durationMs >= 1000 && now - lastPatRewardAtRef.current >= 30_000) {
      lastPatRewardAtRef.current = now;
      fetch('/api/interact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 10 }),
      }).catch(() => {});

      // 元気が上がったことを他のインタラクトと同じ吹き出し（😍＋ハート）で伝える。
      // 発話がないので、表示→お祝いへの切り替えはクリックの音声失敗時と同じく時間で行う
      const patEmoji = prefetchedMood ? getInteractEmoji(prefetchedMood.utilities, prefetchedMood.energy) : '🌸';
      setBubbleEmoji(patEmoji);
      setBubblePartyEnabled(true);
      setBubbleState('visible');
      setTimeout(() => setBubbleState('celebrating'), 600);
    }
  }, [viewer, prefetchedMood]);

  useEffect(() => () => {
    if (patRestoreTimerRef.current) clearTimeout(patRestoreTimerRef.current);
  }, []);

  // --- chat logic ---
  // ユーザーを待たせない方針:
  //   1. 応答テキストを受信しながら逐次バブルに表示（生成中は送信ボタンがスピナー）
  //   2. 全文受信後、発話準備の中央スピナーを表示
  //   3. 音声の再生開始でスピナーを消して発話
  // ランディングから送信した初回メッセージを chat フェーズ移行後に自動送信
  useEffect(() => {
    if (phase === "chat" && pendingFirstMessageRef.current) {
      const msg = pendingFirstMessageRef.current;
      pendingFirstMessageRef.current = null;
      handleSendChat(msg);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const handleGreeting = useCallback(async () => {
    if (!greetingMode) return;
    sendGAEvent('event', 'greeting', { mode: greetingMode });
    // 入室あいさつインタラクション: +10 (fire-and-forget)
    const greetDid = bskySessionRef.current?.did;
    if (greetDid) {
      fetch('/api/interact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 10 }),
      }).catch(() => {});
    }
    const mode = greetingMode;
    setGreetingMode(null);
    setChatProcessing(true);
    setAssistantMessage("");

    const h = getJSTHour();
    const tod = h < 5 ? '夜' : h < 11 ? '朝' : h < 17 ? '昼' : h < 21 ? '夕方' : '夜';

    let elapsedDesc = '';
    if (mode === 'tadaima' && greetingElapsedMsRef.current !== null) {
      const ms = greetingElapsedMsRef.current;
      elapsedDesc = ms < 24 * 3600_000
        ? '前回の来訪から24時間以内の再来訪です'
        : ms < 7 * 24 * 3600_000
        ? '前回の来訪から数日（24時間〜1週間）が経ちました'
        : '前回の来訪から1週間以上が経ちました';
    }

    const nameInstruction = `必ずユーザーの名前「${userName}」を呼びかけてください。`;
    let greetingCtx = mode === 'tadaima'
      ? `\n\n# 今回の挨拶\nユーザーが「ただいま！」と言ってあなたの部屋に帰ってきてくれました。${elapsedDesc}。現在は${tod}です。${nameInstruction}経過時間と時間帯にあわせた「おかえり！」の温かい挨拶をしてください。`
      : mode === 'konnichiwa'
      ? `\n\n# 今回の挨拶\nユーザーが初めてあなたのお部屋に来てくれました。Blueskyでbotたんをフォローしてくれているユーザーです。現在は${tod}です。${nameInstruction}時間帯に合った挨拶をしながら、Blueskyでいつもありがとう・来てくれて嬉しいという気持ちを伝えてください。`
      : `\n\n# 今回の挨拶\nユーザーが初めてあなたのお部屋に来てくれました。Blueskyではまだ繋がっていないユーザーです。現在は${tod}です。${nameInstruction}時間帯に合ったはじめましての挨拶をしてください。`;

    // 40%の確率で過去のプレゼント・会話に言及するコンテキストを追加（ただいまモードのみ）
    if (mode === 'tadaima' && Math.random() < 0.4) {
      try {
        const did = bskySessionRef.current?.did;
        if (did) {
          const giftsRes = await fetch('/api/gift');
          const giftsData = giftsRes.ok ? await giftsRes.json() : null;
          const recentGifts: { content: string }[] = giftsData?.gifts ?? [];

          const recentMessages = chatLog.slice(-4).filter(m => m.role !== 'system');

          if (recentGifts.length > 0 || recentMessages.length > 0) {
            greetingCtx += `\n\n# 過去のやりとり（自然な流れで挨拶に織り込んでOK、毎回言及不要）`;
            if (recentGifts.length > 0) {
              greetingCtx += `\n過去にもらったプレゼント: ${recentGifts.map(g => `「${g.content}」`).join('、')}`;
            }
            if (recentMessages.length > 0) {
              const snippet = recentMessages
                .map(m => `${m.role === 'user' ? 'ユーザー' : 'あなた'}：${stripEmotionTags(parseLanguageContent(m.content, 'ja')).slice(0, 40)}`)
                .join('\n');
              greetingCtx += `\n最近の会話（抜粋）：\n${snippet}`;
            }
          }
        }
      } catch (e) {
        console.error('[handleGreeting past context error]:', e);
      }
    }

    const triggerText = mode === 'tadaima' ? 'ただいま！' : 'こんにちは！';

    const messages: Message[] = [
      { role: "system", content: systemPrompt + greetingCtx + LANG_DIRECTIVE },
      { role: "user", content: triggerText, userName },
    ];

    const stream = await getGeminiResponseStream(messages, userName, lang, regularLevel).catch((e) => {
      if (e.message === "quota_exceeded") setQuotaExceeded(true);
      console.error(e);
      return null;
    });
    if (!stream) { setChatProcessing(false); return; }

    const reader = stream.getReader();
    let fullText = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullText += value;
      }
    } catch (e) {
      console.error(e);
    } finally {
      reader.releaseLock();
    }

    setChatLog(prev => [
      ...prev,
      { role: "user", content: triggerText },
      { role: "assistant", content: fullText },
    ]);
    setChatProcessing(false);

    // あいさつ交換をDB会話履歴に記録
    const did = bskySessionRef.current?.did;
    if (did) {
      (async () => {
        try {
          const historyRes = await fetch('/api/history');
          if (historyRes.ok) {
            const historyData = await historyRes.json();
            if (historyData.isFollower) {
              const currentHistory = historyData.conv_history || [];
              const cleanModelText = stripEmotionTags(parseLanguageContent(fullText, 'ja'));
              const updatedHistory = [
                ...currentHistory,
                { role: 'user', parts: [{ text: triggerText }] },
                { role: 'model', parts: [{ text: cleanModelText }] },
              ];
              await fetch('/api/history', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ conv_history: updatedHistory }),
              });
            }
          }
        } catch (err) {
          console.error('[Save greeting history error]:', err);
        }
      })();
    }

    const greetEmoji = prefetchedMood ? getInteractEmoji(prefetchedMood.utilities, prefetchedMood.energy) : '🌸';
    const jaRawText = parseLanguageContent(fullText, "ja");
    const speakText = stripEmotionTags(jaRawText);
    if (speakText) {
      setIsWaitingForVoice(true);
      safeSpeak(
        jaRawText,
        () => { viewer.pauseHeadTracking(2000); viewer.playVrmaMotion(MOTION_URLS.invitation); setIsWaitingForVoice(false); setIsSpeaking(true); setAssistantMessage(fullText); setBubbleEmoji(greetEmoji); setBubbleState('visible'); },
        () => { setIsSpeaking(false); setBubblePartyEnabled(!!greetDid); setBubbleState('celebrating'); },
        () => { setIsWaitingForVoice(false); setIsSpeaking(false); setAssistantMessage(fullText); }
      );
    } else {
      setAssistantMessage(fullText);
    }
  }, [greetingMode, systemPrompt, userName, lang, safeSpeak, regularLevel, chatLog, prefetchedMood]);

  const handleSendChat = useCallback(
    async (text: string) => {
      if (!text) return;
      if (!isSignedIn && guestTurnCount >= 3) return;
      sendGAEvent('event', 'chat_send');
      setChatProcessing(true);
      setDisplayedMoodContext(null);
      setAssistantMessage("");
      setInviteTexts(null); // チャット開始時に招待テキストの追従を解除
      const messageLog: Message[] = [
        ...chatLog,
        { role: "user", content: text, userName },
      ];
      setChatLog(messageLog);

      // ゲストターン制限: 未サインイン時は3ターンまで
      let nextGuestCount = guestTurnCount;
      if (!isSignedIn) {
        nextGuestCount = guestTurnCount + 1;
        setGuestTurnCount(nextGuestCount);
      }

      const messages: Message[] = [
        { role: "system", content: systemPrompt + LANG_DIRECTIVE },
        ...messageLog,
      ];

      const stream = await getGeminiResponseStream(messages, userName, lang, regularLevel).catch(
        (e) => {
          if (e.message === "quota_exceeded") {
            setQuotaExceeded(true);
          }
          console.error(e);
          return null;
        }
      );
      if (!stream) { setChatProcessing(false); return; }

      const reader = stream.getReader();
      let fullText = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          fullText += value;
          // 表示を遅らせるため、ここでは setAssistantMessage(fullText) を行わない
        }
      } catch (e) {
        console.error(e);
      } finally {
        reader.releaseLock();
      }

      const finalLog: Message[] = [...messageLog, { role: "assistant", content: fullText }];

      setChatLog(finalLog);
      setChatProcessing(false);

      // サインイン済みのフォロワーであれば、会話履歴をデータベースに保存
      const did = bskySessionRef.current?.did;
      if (did) {
        (async () => {
          try {
            // 会話インタラクション: +10 (fire-and-forget)
            fetch('/api/interact', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ amount: 10 }),
            }).catch(() => {});
            const historyRes = await fetch('/api/history');
            if (historyRes.ok) {
              const historyData = await historyRes.json();
              if (historyData.isFollower) {
                const currentHistory = historyData.conv_history || [];
                const cleanModelText = stripEmotionTags(parseLanguageContent(fullText, lang));
                const updatedHistory = [
                  ...currentHistory,
                  {
                    role: 'user',
                    parts: [{ text }]
                  },
                  {
                    role: 'model',
                    parts: [{ text: cleanModelText }]
                  }
                ];

                await fetch('/api/history', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({ conv_history: updatedHistory }),
                });
              }
            }
          } catch (err) {
            console.error('[Save conversation history error]:', err);
          }
        })();
      }

      // 表示言語に関係なく、常に日本語ブロック（[ja]）を抽出して音声合成で発話する
      const jaRawText = parseLanguageContent(fullText, "ja");
      const speakText = stripEmotionTags(jaRawText);
      const chatEmoji = prefetchedMood ? getInteractEmoji(prefetchedMood.utilities, prefetchedMood.energy) : '🌸';
      if (speakText) {
        setIsWaitingForVoice(true);
        safeSpeak(
          jaRawText,
          () => {
            setIsWaitingForVoice(false);
            setIsSpeaking(true);
            // 音声が再生された瞬間にテキストを一括で表示する！
            setAssistantMessage(fullText);
            setBubbleEmoji(chatEmoji);
            setBubbleState('visible');
          },
          () => { setIsSpeaking(false); setBubblePartyEnabled(!!bskySessionRef.current?.did); setBubbleState('celebrating'); },
          () => {
            console.warn("[handleSendChat] TTS request rejected or failed.");
            setIsWaitingForVoice(false);
            setIsSpeaking(false);
            // 失敗した際もテキストを一括で表示する！
            setAssistantMessage(fullText);
          }
        );
      } else {
        // 万が一話すテキストがない場合も表示する
        setAssistantMessage(fullText);
      }
    },
    [systemPrompt, chatLog, userName, lang, safeSpeak, isSignedIn, guestTurnCount, regularLevel, prefetchedMood]
  );

  const handleGiftSend = useCallback(
    async (text: string) => {
      if (!text) return;
      sendGAEvent('event', 'gift_send');
      setChatProcessing(true);
      setAssistantMessage("");
      // React に再レンダリングの機会を与えてスピナーを即表示する
      await new Promise<void>(resolve => setTimeout(resolve, 0));

      try {
        const did = bskySessionRef.current?.did;

        const response = await fetch('/api/gift', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ content: text, lang, userName }),
        });

        const data = await response.json();

        if (!response.ok) {
          const errMsg = data.message ?? (lang === 'ja' ? 'プレゼントを渡せなかったよ…' : 'Could not send the gift...');
          setAssistantMessage(`[sad]${errMsg}`);
          return;
        }

        const thankYou: string = data.thankYou ?? '';
        if (thankYou) {
          // UIの会話ログにギフトエントリを追加
          const giftEntry = lang === 'ja' ? `🎁 プレゼント：「${text}」を渡した` : `🎁 Gift: "${text}"`;
          setChatLog(prev => [
            ...prev,
            { role: "user" as const, content: giftEntry, userName },
            { role: "assistant" as const, content: thankYou },
          ]);
          setIsGiftMode(false);

          // DB会話履歴にも記録
          if (did) {
            (async () => {
              try {
                const historyRes = await fetch('/api/history');
                if (historyRes.ok) {
                  const historyData = await historyRes.json();
                  if (historyData.isFollower) {
                    const currentHistory = historyData.conv_history || [];
                    const cleanModelText = stripEmotionTags(parseLanguageContent(thankYou, 'ja'));
                    const updatedHistory = [
                      ...currentHistory,
                      { role: 'user', parts: [{ text: giftEntry }] },
                      { role: 'model', parts: [{ text: cleanModelText }] },
                    ];
                    await fetch('/api/history', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                      },
                      body: JSON.stringify({ conv_history: updatedHistory }),
                    });
                  }
                }
              } catch (err) {
                console.error('[Save gift history error]:', err);
              }
            })();
          }

          const giftEmoji = prefetchedMood ? getInteractEmoji(prefetchedMood.utilities, prefetchedMood.energy) : '🌸';
          const jaRawText = parseLanguageContent(thankYou, 'ja');
          viewer.playVrmaMotion(MOTION_URLS.gift);
          setIsWaitingForVoice(true);
          safeSpeak(
            jaRawText,
            () => {
              setIsWaitingForVoice(false);
              setIsSpeaking(true);
              setAssistantMessage(thankYou);
              setBubbleEmoji(giftEmoji);
              setBubbleState('visible');
            },
            // プレゼント受理時はサーバー側で +100 済み（受理はサインイン必須）
            () => { setIsSpeaking(false); setBubblePartyEnabled(!!bskySessionRef.current?.did); setBubbleState('celebrating'); },
            () => {
              setIsWaitingForVoice(false);
              setIsSpeaking(false);
              setAssistantMessage(thankYou);
            }
          );
        }
      } catch (e) {
        console.error('[handleGiftSend error]:', e);
        setAssistantMessage(lang === 'ja' ? '[sad]うまく届かなかったよ…もう一度試してみてね。' : '[sad]Something went wrong. Please try again.');
      } finally {
        setChatProcessing(false);
      }
    },
    [lang, userName, safeSpeak, viewer, prefetchedMood, setIsGiftMode]
  );

  const handleOpenMyPage = useCallback(async () => {
    const did = bskySessionRef.current?.did;
    if (!did) return;
    setMyPageLoading(true);
    setIsMyPageOpen(true);
    try {
      const res = await fetch('/api/user-settings');
      if (!res.ok) throw new Error('fetch failed');
      const data = await res.json();
      setMyPageData(data);
      const dateMatch = (data.user_anniv_date ?? "").match(/^--(\d{2})-(\d{2})$/);
      setMyPageForm({
        freq: data.reply_freq ?? 100,
        isU18: data.is_u18 ?? 0,
        isAiOnly: data.is_ai_only ?? 0,
        isDiary: 1 - (data.is_diary ?? 0), // DB: 1=有効(していいよ) ↔ UI: 0=していいよ
        annivName: data.user_anniv_name ?? "",
        annivMM: dateMatch ? dateMatch[1] : "",
        annivDD: dateMatch ? dateMatch[2] : "",
      });
    } catch (e) {
      console.error('[handleOpenMyPage error]:', e);
    } finally {
      setMyPageLoading(false);
    }
  }, []);

  const handleSaveMyPage = useCallback(async () => {
    const did = bskySessionRef.current?.did;
    if (!did) return;
    setMyPageSaving(true);
    try {
      const res = await fetch('/api/user-settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reply_freq: myPageForm.freq,
          is_u18: myPageForm.isU18,
          is_ai_only: myPageForm.isAiOnly,
          is_diary: 1 - myPageForm.isDiary,
          user_anniv_name: myPageForm.annivName.slice(0, 30) || null,
          user_anniv_date: (myPageForm.annivMM && myPageForm.annivDD)
            ? `--${myPageForm.annivMM.padStart(2, '0')}-${myPageForm.annivDD.padStart(2, '0')}`
            : null,
        }),
      });
      if (!res.ok) throw new Error('save failed');
      setIsMyPageOpen(false);
    } catch (e) {
      console.error('[handleSaveMyPage error]:', e);
    } finally {
      setMyPageSaving(false);
    }
  }, [myPageForm]);

  // Dynamic OGP image URL
  const ogImageUrl =
    diagnosisModalState === "result" && fortune
      ? `${BASE_URL}/api/og?${new URLSearchParams({
        name: userName,
        analysis: lang === "ja" ? fortune.analysis_ja : fortune.analysis_en,
        c1: `${lang === "ja" ? fortune.comparisons[0].category_ja : fortune.comparisons[0].category_en}／${lang === "ja" ? fortune.comparisons[0].value_ja : fortune.comparisons[0].value_en}`,
        c2: `${lang === "ja" ? fortune.comparisons[1].category_ja : fortune.comparisons[1].category_en}／${lang === "ja" ? fortune.comparisons[1].value_ja : fortune.comparisons[1].value_en}`,
        c3: `${lang === "ja" ? fortune.comparisons[2].category_ja : fortune.comparisons[2].category_en}／${lang === "ja" ? fortune.comparisons[2].value_ja : fortune.comparisons[2].value_en}`,
        lang,
      }).toString()}`
      : `${BASE_URL}/ogp.png`;

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden font-M_PLUS_2">
      <CrayonFilterDef />
      <UtilityBubble
        state={bubbleState}
        emoji={bubbleEmoji}
        pos={bubblePos}
        onHide={() => setBubbleState('hidden')}
        enableParty={bubblePartyEnabled}
      />
      <Head>
        <title>{t("meta.title")}</title>
        <meta name="description" content={t("meta.description")} />
        <meta property="og:title" content={t("meta.title")} />
        <meta property="og:description" content={t("meta.description")} />
        <meta property="og:image" content={ogImageUrl} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={ogImageUrl} />
      </Head>

      {/* background scrolling posts */}
      <BackgroundPosts />

      {/* 飾ってあるプレゼント（キャラクターの後ろ） */}
      {phase !== "door" && <GiftDecor />}

      {/* VRM viewer — always rendered */}
      <VrmViewer
        onClickCharacter={handleCharacterClick}
        isVisible={phase !== "door"}
        patEnabled={patEnabled}
        onPatStart={handlePatStart}
        onPatEnd={handlePatEnd}
      />

      {!isAuthChecking && (
        <TopBar
          lang={lang}
          phase={phase}
          isSignedIn={isSignedIn}
          isGiftMode={isGiftMode}
          isMuted={isMuted}
          isFpsCapped={isFpsCapped}
          policyLabel={t("policy.link")}
          onOpenHistory={() => setIsHistoryOpen(true)}
          onOpenHelp={() => setShowHelp(true)}
          onOpenPolicy={() => setShowPolicy(true)}
          onSignIn={() => setShowSignInModal(true)}
          onSignOut={handleSignOut}
          onToggleFps={toggleFpsCap}
          onToggleMute={toggleMute}
          onSwitchLocale={switchLocale}
          onOpenDiagnosis={() => setDiagnosisModalState("name")}
          onToggleGift={() => setIsGiftMode(prev => !prev)}
          onOpenMyPage={handleOpenMyPage}
        />
      )}

      {/* ===== DOOR ===== */}
      {phase === "door" && !isAuthChecking && (
        <DoorScene lang={lang} isOpening={doorAnimating} onOpen={handleDoorOpen} />
      )}

      {/* ===== LANDING ===== */}
      {phase === "landing" && !isAuthChecking && !quotaExceeded && diagnosisModalState === "hidden" && (
        <LandingPanel
          lang={lang}
          isSignedIn={isSignedIn}
          assistantMessage={assistantMessage}
          isSpeaking={isSpeaking}
          bubbleTrigger={bubbleTrigger}
          message={landingMessage}
          onMessageChange={setLandingMessage}
          onSubmit={handleLandingSubmit}
          suggestions={landingTemplatePair.map(idx => (isSignedIn ? SIGNED_IN_TEMPLATES : GUEST_TEMPLATES)[idx][lang])}
          onSuggestion={handleLandingTemplateClick}
          onSignIn={() => setShowSignInModal(true)}
          onEnterChat={() => setPhase("chat")}
        />
      )}

      {/* ===== 待ち表示（診断ローディング・チャット処理・音声合成待機） ===== */}
      {((diagnosisModalState === "loading") || (phase === "chat" && (chatProcessing || isWaitingForVoice))) && (
        <ThinkingIndicator lang={lang} reason={diagnosisModalState === "loading" ? "diagnosis" : "chat"} />
      )}

      {/* ===== CHAT ===== */}
      {phase === "chat" && diagnosisModalState === "hidden" && isGreetingModeReady && (
        <ChatView
          lang={lang}
          assistantMessage={assistantMessage}
          isChatProcessing={chatProcessing}
          isSpeaking={isSpeaking}
          bubbleTrigger={bubbleTrigger}
          onSend={handleSendChat}
          quotaExceeded={quotaExceeded}
          isInvitationMode={isInvitationMode}
          isSignedIn={isSignedIn}
          isGiftMode={isGiftMode}
          onGiftSend={handleGiftSend}
          isGiftProcessing={isGiftProcessing}
          guestTurnCount={guestTurnCount}
          onRequestSignIn={() => setShowSignInModal(true)}
          greetingMode={greetingMode}
          onGreeting={handleGreeting}
        />
      )}

      {/* ===== HISTORY PANEL ===== */}
      {isHistoryOpen && (
        <ConvHistoryPanel
          chatLog={chatLog}
          lang={lang}
          onClose={() => setIsHistoryOpen(false)}
        />
      )}

      {/* ===== HELP MODAL ===== */}
      {showHelp && <HelpModal lang={lang} onClose={() => {
        setShowHelp(false);
        window.localStorage.setItem('help_shown', '1');
      }} />}

      {/* ===== MY PAGE OVERLAY ===== */}
      {isMyPageOpen && (
        <MyPageDialog
          lang={lang}
          loading={myPageLoading}
          data={myPageData}
          regularLevel={regularLevel}
          form={myPageForm}
          onChange={(patch) => setMyPageForm(prev => ({ ...prev, ...patch }))}
          saving={myPageSaving}
          onSave={handleSaveMyPage}
          onClose={() => setIsMyPageOpen(false)}
        />
      )}

      {/* ===== SIGN-IN OVERLAY ===== */}
      {showSignInModal && (
        <SignInDialog
          lang={lang}
          isSignedIn={isSignedIn}
          onSignIn={handleSignIn}
          onClose={() => setShowSignInModal(false)}
        />
      )}

      {/* ===== DIAGNOSIS (bottom card) ===== */}
      {diagnosisModalState !== "hidden" && diagnosisModalState !== "loading" && (
        <DiagnosisPanel
          lang={lang}
          step={diagnosisModalState}
          name={diagnosisNameInput}
          onNameChange={setDiagnosisNameInput}
          onNext={() => setDiagnosisModalState("questions")}
          onClose={() => setDiagnosisModalState("hidden")}
          onSubmit={handleDiagnose}
          onQuestionShow={speakQuestion}
          onExpressionChange={handleQuestionExpression}
          fortune={fortune}
          isSignedIn={isSignedIn}
          onSignIn={() => setShowSignInModal(true)}
        />
      )}

      {/* ===== POLICY MODAL ===== */}
      {showPolicy && <PolicyDialog lang={lang} t={t} onClose={() => setShowPolicy(false)} />}

      {/* ===== WELCOME DIALOG (User gesture bypass for autoplay block) ===== */}
      {pendingInvite && (
        <WelcomeDialog lang={lang} isSpeaking={isSpeaking} onPlay={handlePlayWelcomeVoice} />
      )}

      {/* ===== QUOTA EXCEEDED ===== */}
      {quotaExceeded && phase !== "chat" && (
        <QuotaNotice title={t("quota.title")} message={t("quota.message")} />
      )}
    </div>
  );
}

export const getStaticProps: GetStaticProps = async ({ locale }) => ({
  props: {
    ...(await serverSideTranslations(locale ?? "en", ["common"])),
  },
});


