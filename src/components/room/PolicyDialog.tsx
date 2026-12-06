import { Dialog } from "./Dialog";
import type { Lang } from "./types";

type Props = {
  lang: Lang;
  t: (key: string) => string;
  onClose: () => void;
};

/** このアプリについて・データの扱い・クレジット */
export function PolicyDialog({ lang, t, onClose }: Props) {
  return (
    <Dialog
      title={t("policy.title")}
      closeLabel={t("policy.close")}
      onClose={onClose}
      maxWidth={576}
      footer={
        <button type="button" className="ui ui-btn ui-btn--quiet" onClick={onClose}>
          {t("policy.close")}
        </button>
      }
    >
      <div className="policy">
        <div className="policy-section">
          <h3 className="policy-h">
            {t("policy.aboutTitle")}
          </h3>
          <p className="policy-p">
            {lang === "ja" ? (
              <>
                <span>
                  これはBlueskyのbot、全肯定botたん（Blueskyプロフィール:{" "}
                  <a
                    href="https://bsky.app/profile/bot-tan.suibari.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="policy-link"
                  >
                    bot-tan.suibari.com
                  </a>
                  ）とお話できるアプリです。
                </span>
                <br />
                <span className="policy-break">
                  全肯定botたんは、開発者がデザインしたみんなを励ますのが好きな女の子です。詳しくは
                  <a
                    href="https://suibari.com/character"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="policy-link"
                  >
                    紹介ページ
                  </a>
                  をご覧ください。
                </span>
              </>
            ) : (
              <>
                <span>
                  This app allows you to talk to the Bluesky bot, Zenkoitei Bot-tan (Bluesky Profile:{" "}
                  <a
                    href="https://bsky.app/profile/bot-tan.suibari.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="policy-link"
                  >
                    bot-tan.suibari.com
                  </a>
                  ).
                </span>
                <br />
                <span className="policy-break">
                  Zenkoitei Bot-tan is a girl who loves to encourage everyone, designed by the developer. For more details, please visit her{" "}
                  <a
                    href="https://suibari.com/character"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="policy-link"
                  >
                    character page
                  </a>
                  .
                </span>
              </>
            )}
          </p>
        </div>

        <div className="policy-section">
          <h3 className="policy-h">
            {t("policy.aiTitle")}
          </h3>
          <p className="policy-p">
            {t("policy.aiText")}
          </p>
        </div>

        <div className="policy-section">
          <h3 className="policy-h">
            {t("policy.voiceTitle")}
          </h3>
          <p className="policy-p">
            {lang === "ja" ? (
              <>
                本アプリの音声合成には{" "}
                <a
                  href="https://github.com/Aratako/Irodori-TTS"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="policy-link"
                >
                  Irodori-TTS
                </a>
                {" "}を使用しています。botたんの声は Qwen3-TTS で設計したオリジナルの声です。混雑時などは{" "}
                <a
                  href="https://voicevox.hiroshiba.jp/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="policy-link"
                >
                  VOICEVOX
                </a>
                :{" "}
                <a
                  href="https://tsumugi-official.studio.site/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="policy-link"
                >
                  春日部つむぎ
                </a>
                {" "}の音声で代替します。
              </>
            ) : (
              <>
                This app uses{" "}
                <a
                  href="https://github.com/Aratako/Irodori-TTS"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="policy-link"
                >
                  Irodori-TTS
                </a>
                {" "}for voice synthesis. Bot-tan&apos;s voice is an original voice designed with Qwen3-TTS. When the server is busy,{" "}
                <a
                  href="https://voicevox.hiroshiba.jp/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="policy-link"
                >
                  VOICEVOX
                </a>
                :{" "}
                <a
                  href="https://tsumugi-official.studio.site/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="policy-link"
                >
                  Kasukabe Tsumugi
                </a>
                {" "}is used as a fallback.
              </>
            )}
          </p>
        </div>

        <div className="policy-section">
          <h3 className="policy-h">
            {t("policy.historyTitle")}
          </h3>
          <p className="policy-p">
            {t("policy.historyText")}
          </p>
        </div>

        <div className="policy-section">
          <h3 className="policy-h">
            {t("policy.privacyTitle")}
          </h3>
          <p className="policy-p">
            {t("policy.privacyText")}
          </p>
        </div>

        <div className="policy-section">
          <h3 className="policy-h">
            {t("policy.disclaimerTitle")}
          </h3>
          <p className="policy-p">
            {t("policy.disclaimerText")}
          </p>
        </div>

        <div className="policy-section">
          <h3 className="policy-h">
            {t("policy.developerTitle")}
          </h3>
          <p className="policy-p">
            {lang === "ja" ? (
              <>
                本アプリは{" "}
                <a
                  href="https://suibari.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="policy-link"
                >
                  すいばり (suibari.com)
                </a>{" "}
                によって開発されました。
              </>
            ) : (
              <>
                This application was developed by{" "}
                <a
                  href="https://suibari.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="policy-link"
                >
                  suibari (suibari.com)
                </a>
                .
              </>
            )}
          </p>
        </div>
      </div>
    </Dialog>
  );
}
