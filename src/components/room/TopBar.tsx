import { Icon } from "@/components/ui/Icon";
import type { Lang, Phase } from "./types";

type Props = {
  lang: Lang;
  phase: Phase;
  isSignedIn: boolean;
  isGiftMode: boolean;
  isMuted: boolean;
  isFpsCapped: boolean;
  policyLabel: string;
  onOpenHistory: () => void;
  onOpenHelp: () => void;
  onOpenPolicy: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onToggleFps: () => void;
  onToggleMute: () => void;
  onSwitchLocale: (l: Lang) => void;
  onOpenDiagnosis: () => void;
  onToggleGift: () => void;
  onOpenMyPage: () => void;
};

const L = {
  ja: {
    history: "りれき", help: "ヘルプ", signIn: "サインイン", signOut: "サインアウト",
    toQuality: "高品質モードに切り替え", toEco: "省エネモードに切り替え",
    mute: "ミュート", unmute: "ミュート解除", language: "言語",
    diagnosis: "診断", gift: "プレゼント", chat: "チャット", myPage: "マイページ",
  },
  en: {
    history: "History", help: "Help", signIn: "Sign in", signOut: "Sign out",
    toQuality: "Switch to high quality", toEco: "Switch to eco mode",
    mute: "Mute", unmute: "Unmute", language: "Language",
    diagnosis: "Diagnosis", gift: "Gift", chat: "Chat", myPage: "My page",
  },
};

function IconButton({ label, icon, onClick, pressed }: {
  label: string; icon: Parameters<typeof Icon>[0]["name"]; onClick: () => void; pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className="ui ui-btn ui-btn--quiet ui-btn--icon"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
    >
      <Icon name={icon} />
    </button>
  );
}

export function TopBar(p: Props) {
  const l = L[p.lang];
  const inChat = p.isSignedIn && p.phase === "chat";
  return (
    <div className="room-topbar animate-rise">
      <div>
        {p.isSignedIn && <IconButton label={l.history} icon="history" onClick={p.onOpenHistory} />}
      </div>

      <div className="flex flex-col items-end" style={{ gap: 8 }}>
        <div className="ui-row">
          <IconButton label={l.help} icon="help" onClick={p.onOpenHelp} />
          <IconButton label={p.policyLabel} icon="info" onClick={p.onOpenPolicy} />
          {p.isSignedIn ? (
            <IconButton label={l.signOut} icon="logOut" onClick={p.onSignOut} />
          ) : (
            <button type="button" className="ui ui-btn ui-btn--primary" onClick={p.onSignIn}>
              {l.signIn}
            </button>
          )}
        </div>

        <div className="ui-row">
          <IconButton
            label={p.isFpsCapped ? l.toQuality : l.toEco}
            icon={p.isFpsCapped ? "leaf" : "gauge"}
            onClick={p.onToggleFps}
          />
          <IconButton
            label={p.isMuted ? l.unmute : l.mute}
            icon={p.isMuted ? "volumeOff" : "volume"}
            onClick={p.onToggleMute}
          />
          <div className="ui-seg" role="group" aria-label={l.language}>
            {(["en", "ja"] as const).map((code) => (
              <button
                key={code}
                type="button"
                className="ui"
                aria-pressed={p.lang === code}
                onClick={() => p.onSwitchLocale(code)}
              >
                {code === "en" ? "EN" : "日本語"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-end" style={{ gap: 8 }}>
          <button type="button" className="ui ui-btn ui-btn--quiet ui-btn--sm" onClick={p.onOpenDiagnosis}>
            <Icon name="scroll" />
            {l.diagnosis}
          </button>
          {inChat && (
            <button type="button" className="ui ui-btn ui-btn--quiet ui-btn--sm" onClick={p.onToggleGift}>
              <Icon name={p.isGiftMode ? "message" : "gift"} />
              {p.isGiftMode ? l.chat : l.gift}
            </button>
          )}
          {inChat && (
            <button type="button" className="ui ui-btn ui-btn--quiet ui-btn--sm" onClick={p.onOpenMyPage}>
              <Icon name="user" />
              {l.myPage}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
