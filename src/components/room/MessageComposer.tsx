import { Icon } from "@/components/ui/Icon";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  placeholder: string;
  sendLabel: string;
  disabled?: boolean;
  busy?: boolean;
  variant?: "chat" | "gift";
  maxLength?: number;
};

/** 入力欄 + 送信ボタン。チャットとプレゼントで共通 */
export function MessageComposer({
  value, onChange, onSubmit, placeholder, sendLabel,
  disabled = false, busy = false, variant = "chat", maxLength,
}: Props) {
  const isGift = variant === "gift";
  return (
    <div className="ui-row">
      <input
        type="text"
        className={`ui ui-input ${isGift ? "ui-input--gift" : ""}`}
        value={value}
        maxLength={maxLength}
        onChange={(e) => onChange(maxLength ? e.target.value.slice(0, maxLength) : e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && !e.shiftKey) {
            e.preventDefault();
            onSubmit();
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        disabled={disabled}
      />
      <button
        type="button"
        className={`ui ui-btn ui-btn--lg ui-btn--icon ${isGift ? "ui-btn--gift" : "ui-btn--primary"}`}
        onClick={onSubmit}
        disabled={disabled || busy || !value.trim()}
        aria-label={sendLabel}
        title={sendLabel}
      >
        {busy
          ? <span className={`ui-spinner ${isGift ? "ui-spinner--on-gift" : "ui-spinner--on-mint"}`} />
          : <Icon name="send" />}
      </button>
    </div>
  );
}

type SuggestionsProps = {
  label: string;
  items: string[];
  onPick: (text: string) => void;
  disabled?: boolean;
};

export function Suggestions({ label, items, onPick, disabled = false }: SuggestionsProps) {
  return (
    <div className="ui-row">
      <span className="ui-meta" style={{ flexShrink: 0, whiteSpace: "nowrap" }}>{label}</span>
      {items.map((text, i) => (
        <button
          key={i}
          type="button"
          className="ui ui-chip"
          onClick={() => onPick(text)}
          disabled={disabled}
          title={text}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
