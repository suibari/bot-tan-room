import { useEffect } from "react";
import { Dialog } from "./room/Dialog";
import { Icon, type IconName } from "./ui/Icon";

type Props = {
  lang: "ja" | "en";
  onClose: () => void;
};

const PROFILE_URL = "https://bsky.app/profile/bot-tan.com";

const LABELS = {
  ja: {
    title: "ヘルプ",
    soundWarning: "botたんがしゃべるときに音が出ます",
    features: [
      ["message", "あいさつ", "サインイン後にページを開くと、時間帯などに合わせてbotたんが特別なあいさつをしてくれます"],
      ["activity", "バイオリズム", "クリックなどのアクションで、Blueskyのbotたんを元気づけられます。元気になると、たくさんポストするかも"],
      ["gift", "プレゼント", "サインイン後、右上の「プレゼント」からbotたんにプレゼントを贈れます。1日1回まで。贈ったものは絵になって、しばらくお部屋に飾られます（誰が贈ったかは表示されません）。Blueskyのbotたんが反応してくれるかも"],
      ["history", "会話りれき", "Blueskyでbotたんをフォローしていると、チャットの履歴が残ります。左上のりれきボタンからいつでも振り返れます"],
      ["scroll", "全肯定診断", "右上の「診断」から、botたんがあなたの性格を分析します。結果はBlueskyでシェアできます"],
      ["mail", "あなたへの特別なメッセージ", "数日後、Blueskyのbotたんがあなただけのメッセージを用意してお部屋に招待します。お誘いが届いたら、またお部屋に来てね"],
    ] as [IconName, string, string][],
    analytics: "このアプリはサービス改善のため Google Analytics を使用しています",
    close: "とじる",
  },
  en: {
    title: "Help",
    soundWarning: "Sound plays when bot-tan speaks",
    features: [
      ["message", "Greeting", "After you sign in, bot-tan greets you with a special message based on the time of day when you open the page"],
      ["activity", "Biorhythm", "Actions like clicking cheer up bot-tan on Bluesky. An energized bot-tan might post more"],
      ["gift", "Gift", "After signing in, use Gift at the top right to send bot-tan a present, once a day. Your gift becomes a picture and is displayed in the room for a while (who sent it is not shown). Bot-tan might react on Bluesky"],
      ["history", "Chat history", "If you follow bot-tan on Bluesky, your chats are saved. Open History at the top left to look back at them"],
      ["scroll", "Personality diagnosis", "Use Diagnosis at the top right and bot-tan will read your personality. You can share the result on Bluesky"],
      ["mail", "A message just for you", "A few days after your visit, bot-tan prepares a personal message and invites you back to the room on Bluesky. Come back when it arrives"],
    ] as [IconName, string, string][],
    analytics: "This app uses Google Analytics to improve the service",
    close: "Close",
  },
};

export function HelpModal({ lang, onClose }: Props) {
  const l = LABELS[lang];
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <Dialog
      title={l.title}
      closeLabel={l.close}
      onClose={onClose}
      maxWidth={576}
      footer={<button type="button" className="ui ui-btn ui-btn--quiet" onClick={onClose}>{l.close}</button>}
    >
      <div className="policy">
        <p className="policy-p">
          {lang === "ja" ? (
            <>このアプリは、<a className="policy-link" href={PROFILE_URL} target="_blank" rel="noopener noreferrer">全肯定botたん</a>の3Dモデルと会話などをして遊べるアプリです</>
          ) : (
            <>Talk and play with a 3D model of <a className="policy-link" href={PROFILE_URL} target="_blank" rel="noopener noreferrer">Zenkoutei bot-tan</a> from Bluesky</>
          )}
        </p>

        <p className="ui-row" style={{ margin: 0, padding: "8px 12px", borderRadius: 12, background: "var(--paper-hover)", color: "var(--ink-1)" }}>
          <Icon name="volume" />
          {l.soundWarning}
        </p>

        <ul className="help-list">
          {l.features.map(([icon, title, desc]) => (
            <li key={title}>
              <span className="help-icon"><Icon name={icon} /></span>
              <div>
                <h3 className="policy-h">{title}</h3>
                <p className="policy-p">{desc}</p>
              </div>
            </li>
          ))}
        </ul>

        <p className="ui-meta" style={{ margin: 0 }}>{l.analytics}</p>
      </div>
    </Dialog>
  );
}
