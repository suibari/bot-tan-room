import type { Lang } from "./types";

type Props = {
  lang: Lang;
  isOpening: boolean;
  onOpen: () => void;
};

export function DoorPlate({ lang }: { lang: Lang }) {
  return <span className="door-plate">{lang === "ja" ? "botたんのお部屋" : "Bot-tan's Room"}</span>;
}

/** 入室前の場面。ドアをクリックするかボタンでノックすると開く */
export function DoorScene({ lang, isOpening, onOpen }: Props) {
  const knock = lang === "ja" ? "ドアをノックしてみる" : "Knock on the door";
  return (
    <div
      className="absolute inset-0 z-20 flex flex-col items-center justify-center animate-rise"
      style={{ gap: 40 }}
    >
      <div className="door">
        <div className="door__shadow" />
        <div className="door__frame" />
        <div className="door__light" />
        <div
          className={`door__leaf ${isOpening ? "door-opening" : ""}`}
          onClick={isOpening ? undefined : onOpen}
          role="presentation"
        >
          <div className="door__panel door__panel--top" />
          <div className="door__panel door__panel--bottom" />
          <DoorPlate lang={lang} />
          <div className="door__knob" />
        </div>
      </div>
      <button
        className="ui ui-btn ui-btn--primary ui-btn--lg"
        onClick={onOpen}
        disabled={isOpening}
        style={{ visibility: isOpening ? "hidden" : "visible" }}
      >
        {knock}
      </button>
    </div>
  );
}
