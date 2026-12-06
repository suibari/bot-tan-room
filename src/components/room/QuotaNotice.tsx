import { Icon } from "@/components/ui/Icon";

/** チャット前に今日の上限へ達したときの案内 */
export function QuotaNotice({ title, message }: { title: string; message: string }) {
  return (
    <div className="room-bottom">
      <section className="ui-card animate-rise" role="status" style={{ padding: 20, gap: 8 }}>
        <div className="ui-row" style={{ color: "var(--danger)", fontSize: 16, fontWeight: 500 }}>
          <Icon name="alert" />
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 500 }}>{title}</h2>
        </div>
        <p style={{ margin: 0, paddingLeft: 24, fontSize: 14, lineHeight: 1.7, color: "var(--ink-2)" }}>{message}</p>
      </section>
    </div>
  );
}
