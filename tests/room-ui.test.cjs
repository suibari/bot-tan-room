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
  assert.match(render(LandingPanel, landingProps()), /Blueskyでサインインして、botたんと遊ぼう/);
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
  ];
  for (const html of screens) {
    const t = text(html);
    assert.doesNotMatch(t, EMOJI, t);
    assert.doesNotMatch(t, /[!！]|\.\.\./, t);
  }
});
