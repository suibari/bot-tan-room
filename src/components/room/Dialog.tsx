import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

type Props = {
  title: string;
  closeLabel?: string;
  onClose?: () => void;
  children: ReactNode;
  maxWidth?: number;
};

/** 画面中央のダイアログ。背景クリックか閉じるボタンで閉じる */
export function Dialog({ title, closeLabel, onClose, children, maxWidth = 480 }: Props) {
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center ui-scrim animate-rise"
      style={{ padding: 16 }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="ui-card"
        style={{ width: "100%", maxWidth, padding: 24, gap: 16, background: "var(--paper-solid)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ui-row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500, color: "var(--ink-1)" }}>{title}</h2>
          {onClose && (
            <button
              type="button"
              className="ui ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm"
              onClick={onClose}
              aria-label={closeLabel ?? "Close"}
              title={closeLabel}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
