// Room UI コンポーネントを react-dom/server で描画して確認する。
// 既存テストと同じく typescript の transpileModule で TSX を読み込む。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const SRC = path.join(__dirname, '..', 'src');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith('@/')) request = path.join(SRC, request.slice(2));
  return originalResolve.call(this, request, ...rest);
};
for (const ext of ['.ts', '.tsx']) {
  require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(
    fs.readFileSync(filename, 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } },
  ).outputText, filename);
}

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { TopBar } = require('../src/components/room/TopBar.tsx');
const { DoorScene } = require('../src/components/room/DoorScene.tsx');
const { LandingPanel } = require('../src/components/room/LandingPanel.tsx');
const { ChatView } = require('../src/components/chatView.tsx');
const { AssistantBubble } = require('../src/components/assistantBubble.tsx');
const { WelcomeDialog } = require('../src/components/room/WelcomeDialog.tsx');
const { SignInDialog } = require('../src/components/room/SignInDialog.tsx');
const { QuotaNotice } = require('../src/components/room/QuotaNotice.tsx');
const { ThinkingIndicator } = require('../src/components/room/ThinkingIndicator.tsx');
const { MyPageDialog, DEFAULT_MY_PAGE_FORM } = require('../src/components/room/MyPageDialog.tsx');
const { DiagnosisPanel } = require('../src/components/room/DiagnosisPanel.tsx');
const { PolicyDialog } = require('../src/components/room/PolicyDialog.tsx');
const { HelpModal } = require('../src/components/HelpModal.tsx');
const { ConvHistoryPanel } = require('../src/components/ConvHistoryPanel.tsx');
const status = require('../src/features/mypage/status.ts');

const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const noop = () => {};
const text = html => html.replace(/<[^>]+>/g, ' ');
const EMOJI = /\p{Extended_Pictographic}/u;

const topBarProps = (over = {}) => ({
  lang: 'ja', phase: 'landing', isSignedIn: false, isGiftMode: false, isMuted: false, isFpsCapped: true,
  policyLabel: 'ポリシー', onOpenHistory: noop, onOpenHelp: noop, onOpenPolicy: noop, onSignIn: noop,
  onSignOut: noop, onToggleFps: noop, onToggleMute: noop, onSwitchLocale: noop, onOpenDiagnosis: noop,
  onToggleGift: noop, onOpenMyPage: noop, ...over,
});

const landingProps = (over = {}) => ({
  lang: 'ja', isSignedIn: false, assistantMessage: '', isSpeaking: false, bubbleTrigger: 0,
  message: '', onMessageChange: noop, onSubmit: noop, suggestions: ['好きなものは？', '何してたの？'],
  onSuggestion: noop, onSignIn: noop, onEnterChat: noop, ...over,
});

const chatProps = (over = {}) => ({
  lang: 'ja', assistantMessage: '', isChatProcessing: false, onSend: noop, ...over,
});

test('TopBar: サインイン前は「りれき」を出さずサインインボタンを出す', () => {
  const html = render(TopBar, topBarProps());
  assert.match(html, />サインイン</);
  assert.doesNotMatch(html, /aria-label="りれき"/);
  assert.doesNotMatch(html, /マイページ/);
});

test('TopBar: サインイン後のチャットではプレゼントとマイページを出す', () => {
  const html = render(TopBar, topBarProps({ isSignedIn: true, phase: 'chat' }));
  assert.match(html, /aria-label="りれき"/);
  assert.match(html, /aria-label="サインアウト"/);
  assert.match(html, /プレゼント/);
  assert.match(html, /マイページ/);
  assert.match(render(TopBar, topBarProps({ isSignedIn: true, phase: 'chat', isGiftMode: true })), /data-icon="message"/);
});

test('TopBar: 言語切替は選択中の言語を aria-pressed で示す', () => {
  const html = render(TopBar, topBarProps({ lang: 'en' }));
  assert.match(html, /aria-pressed="true"[^>]*>EN</);
  assert.match(html, /aria-pressed="false"[^>]*>日本語</);
});

test('TopBar: ミュートと省エネの状態でアイコンと説明が変わる', () => {
  const html = render(TopBar, topBarProps({ isMuted: true, isFpsCapped: false }));
  assert.match(html, /aria-label="ミュート解除"/);
  assert.match(html, /data-icon="volumeOff"/);
  assert.match(html, /aria-label="省エネモードに切り替え"/);
});

test('DoorScene: ドアプレートとノックボタン。開いている間はボタンを押せない', () => {
  const closed = render(DoorScene, { lang: 'ja', isOpening: false, onOpen: noop });
  assert.match(closed, /botたんのお部屋/);
  assert.match(closed, /ドアをノックしてみる/);
  assert.doesNotMatch(closed, /door-opening/);
  const opening = render(DoorScene, { lang: 'en', isOpening: true, onOpen: noop });
  assert.match(opening, /Bot-tan&#x27;s Room/);
  assert.match(opening, /door-opening/);
  assert.match(opening, /<button[^>]*disabled/);
});

test('LandingPanel: サインイン状態で一番下のボタンが切り替わる', () => {
  assert.match(render(LandingPanel, landingProps()), /Blueskyでサインインして遊ぼう/);
  const signedIn = render(LandingPanel, landingProps({ isSignedIn: true }));
  assert.match(signedIn, /チャットへ/);
  assert.doesNotMatch(signedIn, /Blueskyでサインイン/);
});

test('LandingPanel: 空の入力では送信できず、おすすめが並ぶ', () => {
  const html = render(LandingPanel, landingProps());
  assert.match(html, /<button[^>]*disabled=""[^>]*aria-label="送信"/);
  assert.match(html, /好きなものは？/);
  assert.match(html, /何してたの？/);
  assert.doesNotMatch(render(LandingPanel, landingProps({ message: 'やあ' })), /disabled=""[^>]*aria-label="送信"/);
});

test('ChatView: 状態ごとに入力欄の代わりの表示が出る', () => {
  assert.match(render(ChatView, chatProps({ isInvitationMode: true })), /botたんからお迎えのメッセージ/);
  assert.match(render(ChatView, chatProps({ greetingMode: 'tadaima' })), /ただいま！/);
  assert.match(render(ChatView, chatProps({ quotaExceeded: true })), /お部屋が満員になりました/);
  assert.match(render(ChatView, chatProps({ guestTurnCount: 3 })), /続きを話すにはサインインしてね/);
  assert.doesNotMatch(render(ChatView, chatProps({ guestTurnCount: 3, isSignedIn: true })), /続きを話すには/);
  assert.match(render(ChatView, chatProps({ isSignedIn: true, isGiftMode: true })), /ui-card--gift[\s\S]*プレゼントの名前/);
});

test('ChatView: 返答待ちの間は送信ボタンがスピナーになる', () => {
  const html = render(ChatView, chatProps({ isChatProcessing: true }));
  assert.match(html, /ui-spinner/);
  assert.match(html, /<input[^>]*disabled/);
});

test('AssistantBubble: 話している間だけ在室ランプが点く', () => {
  const msg = '[ja][happy]おかえり[en][happy]Welcome back';
  assert.match(render(AssistantBubble, { message: msg, lang: 'ja', isSpeaking: true }), /data-live="true"[\s\S]*おかえり/);
  assert.match(render(AssistantBubble, { message: msg, lang: 'en', isSpeaking: false }), /data-live="false"[\s\S]*Welcome back/);
  assert.equal(render(AssistantBubble, { message: '', lang: 'ja' }), '');
});

const NOW = Date.parse('2026-12-06T12:00:00Z');
const hoursAgo = h => new Date(NOW - h * 3600e3).toISOString();
const fortune = {
  analysis_ja: 'まわりをよく見ている人だよ', analysis_en: 'You notice everyone',
  comparisons: [
    { category_ja: '動物', value_ja: 'カワウソ', category_en: 'Animal', value_en: 'Otter' },
    { category_ja: '天気', value_ja: '晴れ', category_en: 'Weather', value_en: 'Sunny' },
    { category_ja: '飲み物', value_ja: 'ほうじ茶', category_en: 'Drink', value_en: 'Hojicha' },
  ],
};
const myPageProps = (over = {}) => ({
  lang: 'ja', loading: false, regularLevel: 7, saving: false, onSave: noop, onClose: noop, onChange: noop, now: NOW,
  data: { created_at: hoursAgo(24 * 412), last_uranai_at: hoursAgo(3), last_analyze_at: null, conv_history: '[1,2,3]', gift_count: 9 },
  form: DEFAULT_MY_PAGE_FORM, ...over,
});
const diagnosisProps = (over = {}) => ({
  lang: 'ja', step: 'name', name: '', onNameChange: noop, onNext: noop, onClose: noop, onSubmit: noop,
  fortune: null, isSignedIn: false, onSignIn: noop, ...over,
});
const policyT = key => ({ 'policy.title': 'このアプリについて', 'policy.close': '閉じる' }[key] ?? key);

test('status: クールダウンは未使用なら ready、使用後は残り時間を返す', () => {
  assert.deepEqual(status.cooldown(null, 8, NOW), { ready: true, remainHours: null });
  assert.deepEqual(status.cooldown(hoursAgo(3), 8, NOW), { ready: false, remainHours: 5 });
  assert.deepEqual(status.cooldown(hoursAgo(8), 8, NOW), { ready: true, remainHours: null });
  assert.equal(status.daysSince(hoursAgo(49), NOW), 2);
  assert.equal(status.daysSince(undefined, NOW), null);
});

test('status: 会話回数は配列・JSON文字列・壊れた値を扱える', () => {
  assert.equal(status.countConversations([1, 2]), 2);
  assert.equal(status.countConversations('[1,2,3]'), 3);
  assert.equal(status.countConversations('{broken'), 0);
  assert.equal(status.countConversations('{"a":1}'), 0);
  assert.equal(status.countConversations(null), 0);
});

test('status: 記念日は月日の片方だけ・存在しない日をはじく', () => {
  assert.equal(status.anniversaryDateError('', '', 'ja'), null);
  assert.equal(status.anniversaryDateError('02', '29', 'ja'), null);
  assert.equal(status.anniversaryDateError('02', '', 'ja'), '月と日の両方を選んでね');
  assert.equal(status.anniversaryDateError('04', '31', 'ja'), '4月は30日までです');
  assert.equal(status.anniversaryDateError('11', '31', 'en'), 'Month 11 has at most 30 days');
});

test('MyPageDialog: ステータスと設定を表示し、日付エラー中は保存できない', () => {
  const html = render(MyPageDialog, myPageProps());
  assert.match(html, /412日/);
  assert.match(html, /Lv 7/);
  assert.match(html, /あと5時間/);
  assert.match(html, /いつでもOK/);
  assert.match(html, /3回/);
  assert.match(html, /9個/);
  assert.doesNotMatch(html, /<button[^>]*disabled=""[^>]*>保存/);
  const bad = render(MyPageDialog, myPageProps({ form: { ...DEFAULT_MY_PAGE_FORM, annivMM: '02', annivDD: '30' } }));
  assert.match(bad, /2月は29日までです/);
  assert.match(bad, /<button[^>]*disabled=""[^>]*>保存/);
});

test('MyPageDialog: 読み込み中はスピナーだけで保存ボタンを出さない', () => {
  const html = render(MyPageDialog, myPageProps({ loading: true }));
  assert.match(html, /ui-spinner/);
  assert.doesNotMatch(html, /保存/);
});

test('DiagnosisPanel: 名前 → 結果の各段階', () => {
  assert.match(render(DiagnosisPanel, diagnosisProps()), /<button[^>]*disabled=""[^>]*>次へ/);
  assert.doesNotMatch(render(DiagnosisPanel, diagnosisProps({ name: 'すいばり' })), /disabled=""[^>]*>次へ/);
  const result = render(DiagnosisPanel, diagnosisProps({ step: 'result', name: 'すいばり', fortune }));
  assert.match(result, /診断結果/);
  assert.match(result, /まわりをよく見ている人だよ/);
  assert.match(result, /<dt>動物<\/dt><dd>カワウソ<\/dd>/);
  assert.match(result, /サインインして、結果について話そう/);
  assert.doesNotMatch(render(DiagnosisPanel, diagnosisProps({ step: 'result', fortune, isSignedIn: true })), /結果について話そう/);
});

test('ConvHistoryPanel: 空のときの案内と、発言者ごとの表示', () => {
  assert.match(render(ConvHistoryPanel, { chatLog: [], lang: 'ja', onClose: noop }), /まだ会話がないよ/);
  const html = render(ConvHistoryPanel, { lang: 'ja', onClose: noop, chatLog: [
    { role: 'user', content: 'ただいま', userName: 'すいばり' },
    { role: 'assistant', content: '[ja][happy]おかえり[en][happy]Welcome back' },
  ] });
  assert.match(html, /2件/);
  assert.match(html, /すいばり[\s\S]*ただいま[\s\S]*botたん[\s\S]*おかえり/);
  assert.doesNotMatch(html, /Welcome back|\[happy\]/);
});

test('Room UI の文言に絵文字・感嘆符・「...」を使わない（キャラのセリフは除く）', () => {
  const screens = [
    render(TopBar, topBarProps({ isSignedIn: true, phase: 'chat' })),
    render(TopBar, topBarProps({ lang: 'en' })),
    render(DoorScene, { lang: 'ja', isOpening: false, onOpen: noop }),
    render(LandingPanel, landingProps({ suggestions: ['a', 'b'] })),
    render(LandingPanel, landingProps({ lang: 'en', suggestions: ['a', 'b'] })),
    render(ChatView, chatProps({ isInvitationMode: true })),
    render(ChatView, chatProps({ quotaExceeded: true, lang: 'en' })),
    render(ChatView, chatProps({ isSignedIn: true, isGiftMode: true })),
    render(WelcomeDialog, { lang: 'ja', isSpeaking: false, onPlay: noop }),
    render(WelcomeDialog, { lang: 'en', isSpeaking: true, onPlay: noop }),
    render(SignInDialog, { lang: 'ja', isSignedIn: false, onSignIn: async () => {}, onClose: noop }),
    render(QuotaNotice, { title: 'お部屋が満員になりました', message: 'また明日ね' }),
    render(ThinkingIndicator, { lang: 'ja', reason: 'diagnosis' }),
    render(MyPageDialog, myPageProps()),
    render(MyPageDialog, myPageProps({ lang: 'en' })),
    render(DiagnosisPanel, diagnosisProps()),
    render(DiagnosisPanel, diagnosisProps({ lang: 'en', step: 'result', name: 'Sui', fortune })),
    render(HelpModal, { lang: 'ja', onClose: noop }),
    render(HelpModal, { lang: 'en', onClose: noop }),
    render(PolicyDialog, { lang: 'ja', t: policyT, onClose: noop }),
    render(PolicyDialog, { lang: 'en', t: policyT, onClose: noop }),
    render(ConvHistoryPanel, { chatLog: [], lang: 'ja', onClose: noop }),
  ];
  for (const html of screens) {
    const t = text(html);
    assert.doesNotMatch(t, EMOJI, t);
    assert.doesNotMatch(t, /[!！]|\.\.\./, t);
  }
});
