import { useState } from "react";
import { Icon } from "./ui/Icon";

const MANUAL_URL = "https://github.com/suibari/bsky-affirmative-bot";

export function DiaryTooltip({ lang }: { lang: "ja" | "en" }) {
  const [show, setShow] = useState(false);
  const label = lang === "ja" ? "日記について" : "About the diary";
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        className="ui ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm"
        style={{ width: 24, height: 24, color: "var(--ink-3)" }}
        onClick={(e) => { e.stopPropagation(); setShow(v => !v); }}
        aria-label={label}
        aria-expanded={show}
        title={label}
      >
        <Icon name="info" />
      </button>
      {show && (
        <span className="ui-tooltip" style={{ bottom: 28, left: 0, width: 232 }}>
          {lang === "ja"
            ? <>日記機能はDiscordメンバーに加入すると使えます。詳しくは<a className="policy-link" href={MANUAL_URL} target="_blank" rel="noopener noreferrer">マニュアル</a>へ</>
            : <>Join the Discord to use the diary feature. See the <a className="policy-link" href={MANUAL_URL} target="_blank" rel="noopener noreferrer">manual</a></>}
        </span>
      )}
    </span>
  );
}
