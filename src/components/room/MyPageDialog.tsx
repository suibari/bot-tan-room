import type { ReactNode } from "react";
import { DiaryTooltip } from "@/components/DiaryTooltip";
import { anniversaryDateError, cooldown, countConversations, daysSince } from "@/features/mypage/status";
import { Dialog } from "./Dialog";
import type { Lang } from "./types";

/** 0 = していいよ / 1 = しちゃだめ（UI 上の値） */
type Allow = 0 | 1;

export type MyPageForm = {
  freq: number;
  isU18: number;
  isAiOnly: number;
  isDiary: number;
  annivName: string;
  annivMM: string;
  annivDD: string;
};

export const DEFAULT_MY_PAGE_FORM: MyPageForm = {
  freq: 100, isU18: 0, isAiOnly: 0, isDiary: 0, annivName: "", annivMM: "", annivDD: "",
};

export type MyPageData = {
  created_at?: string | null;
  last_uranai_at?: string | null;
  last_analyze_at?: string | null;
  conv_history?: unknown;
  gift_count?: number | null;
};

type Props = {
  lang: Lang;
  loading: boolean;
  data: MyPageData | null;
  regularLevel: number;
  form: MyPageForm;
  onChange: (patch: Partial<MyPageForm>) => void;
  saving: boolean;
  onSave: () => void;
  onClose: () => void;
  now?: number;
};

const L = {
  ja: {
    title: "マイページ", close: "閉じる", status: "ステータス", settings: "設定",
    days: "Blueskyでのつきあい", level: "お部屋での関係", fortune: "占い", analysis: "分析",
    convs: "会話した回数", gifts: "あげたプレゼント",
    ready: "いつでもOK", wait: (h: number) => `あと${h}時間`,
    dayUnit: "日", convUnit: "回", giftUnit: "個",
    freq: "リプライ頻度", aiReply: "AIリプライ", fixedReply: "定型文リプライ", diary: "日記",
    allow: "していいよ", deny: "しちゃだめ",
    anniv: "記念日", annivName: "名前", annivNamePh: "誕生日", annivDate: "日付",
    month: "月", day: "日", save: "保存", saving: "保存中",
  },
  en: {
    title: "My page", close: "Close", status: "Status", settings: "Settings",
    days: "Days with bot-tan on Bluesky", level: "Room relationship", fortune: "Fortune", analysis: "Analysis",
    convs: "Conversations", gifts: "Gifts given",
    ready: "Ready", wait: (h: number) => `In ${h}h`,
    dayUnit: " days", convUnit: "", giftUnit: "",
    freq: "Reply frequency", aiReply: "AI replies", fixedReply: "Template replies", diary: "Diary",
    allow: "Allow", deny: "Don't",
    anniv: "Anniversary", annivName: "Name", annivNamePh: "Birthday", annivDate: "Date",
    month: "Month", day: "Day", save: "Save", saving: "Saving",
  },
};

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="mypage-row">
      <span className="mypage-label">{label}</span>
      <span className="mypage-value">{children}</span>
    </div>
  );
}

function AllowSwitch({ label, value, onChange, lang }: {
  label: ReactNode; value: number; onChange: (v: Allow) => void; lang: Lang;
}) {
  const l = L[lang];
  return (
    <div className="mypage-row">
      <span className="mypage-label">{label}</span>
      <div className="ui-seg" role="group" style={{ height: 36 }}>
        {([0, 1] as const).map((v) => (
          <button key={v} type="button" className="ui" style={{ height: 26 }} aria-pressed={value === v} onClick={() => onChange(v)}>
            {v === 0 ? l.allow : l.deny}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MyPageDialog({ lang, loading, data, regularLevel, form, onChange, saving, onSave, onClose, now = Date.now() }: Props) {
  const l = L[lang];
  const dateError = anniversaryDateError(form.annivMM, form.annivDD, lang);
  const showData = !loading && data;

  return (
    <Dialog
      title={l.title}
      closeLabel={l.close}
      onClose={onClose}
      maxWidth={520}
      footer={showData ? (
        <button type="button" className="ui ui-btn ui-btn--primary" onClick={onSave} disabled={saving || !!dateError}>
          {saving && <span className="ui-spinner ui-spinner--on-mint" style={{ width: 14, height: 14 }} />}
          {saving ? l.saving : l.save}
        </button>
      ) : undefined}
    >
      {loading && (
        <div className="flex justify-center" style={{ padding: "32px 0" }}><span className="ui-spinner" /></div>
      )}

      {showData && (() => {
        const fortune = cooldown(data.last_uranai_at, 8, now);
        const analysis = cooldown(data.last_analyze_at, 24, now);
        return (
          <>
            <section className="mypage-section">
              <h3 className="mypage-h">{l.status}</h3>
              <Row label={l.days}>{daysSince(data.created_at, now) ?? "–"}{l.dayUnit}</Row>
              <Row label={l.level}>Lv {regularLevel}</Row>
              <Row label={l.fortune}>
                {fortune.ready ? l.ready : <span className="mypage-muted">{l.wait(fortune.remainHours)}</span>}
              </Row>
              <Row label={l.analysis}>
                {analysis.ready ? l.ready : <span className="mypage-muted">{l.wait(analysis.remainHours)}</span>}
              </Row>
              <Row label={l.convs}>{countConversations(data.conv_history)}{l.convUnit}</Row>
              <Row label={l.gifts}>{data.gift_count ?? 0}{l.giftUnit}</Row>
            </section>

            <section className="mypage-section">
              <h3 className="mypage-h">{l.settings}</h3>
              <div className="mypage-row" style={{ flexWrap: "wrap", rowGap: 4 }}>
                <label className="mypage-label" htmlFor="mypage-freq">{l.freq}</label>
                <span className="mypage-value">{form.freq}%</span>
                <input
                  id="mypage-freq"
                  type="range" min={0} max={100} value={form.freq}
                  onChange={(e) => onChange({ freq: Number(e.target.value) })}
                  className="input-range"
                  style={{ flexBasis: "100%", margin: "8px 0" }}
                />
              </div>
              <AllowSwitch lang={lang} label={l.aiReply} value={form.isU18} onChange={(v) => onChange({ isU18: v })} />
              <AllowSwitch lang={lang} label={l.fixedReply} value={form.isAiOnly} onChange={(v) => onChange({ isAiOnly: v })} />
              <AllowSwitch
                lang={lang}
                label={<span className="ui-row" style={{ gap: 4 }}>{l.diary}<DiaryTooltip lang={lang} /></span>}
                value={form.isDiary}
                onChange={(v) => onChange({ isDiary: v })}
              />
            </section>

            <section className="mypage-section">
              <h3 className="mypage-h">{l.anniv}</h3>
              <div className="mypage-field">
                <label className="mypage-label" htmlFor="mypage-anniv-name">{l.annivName}</label>
                <input
                  id="mypage-anniv-name"
                  type="text"
                  className="ui ui-input ui-input--sm"
                  value={form.annivName}
                  onChange={(e) => onChange({ annivName: e.target.value })}
                  placeholder={l.annivNamePh}
                  maxLength={30}
                />
              </div>
              <div className="mypage-field">
                <span className="mypage-label">{l.annivDate}</span>
                <div className="ui-row">
                  <select className="ui ui-select" aria-label={l.month} value={form.annivMM} onChange={(e) => onChange({ annivMM: e.target.value })}>
                    <option value="">–</option>
                    {Array.from({ length: 12 }, (_, i) => {
                      const m = String(i + 1).padStart(2, "0");
                      return <option key={m} value={m}>{i + 1}{lang === "ja" ? "月" : ""}</option>;
                    })}
                  </select>
                  <select className="ui ui-select" aria-label={l.day} value={form.annivDD} onChange={(e) => onChange({ annivDD: e.target.value })}>
                    <option value="">–</option>
                    {Array.from({ length: 31 }, (_, i) => {
                      const d = String(i + 1).padStart(2, "0");
                      return <option key={d} value={d}>{i + 1}{lang === "ja" ? "日" : ""}</option>;
                    })}
                  </select>
                </div>
              </div>
              {dateError && <p role="alert" className="mypage-error">{dateError}</p>}
            </section>
          </>
        );
      })()}
    </Dialog>
  );
}
