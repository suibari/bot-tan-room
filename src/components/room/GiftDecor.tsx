import { useEffect, useState } from "react";

/** /api/room-decor が返す、いま飾っている贈り物1件。 */
export type DecorItem = {
  id: number;
  url: string;
  /** 贈り物の名前（ユーザー入力・審査済み）。 */
  content: string;
  size: "S" | "M" | "L";
};

const MAX_ITEMS = 5;
const LABEL_MS = 4000;

// 置き場所。新しい贈り物から順に埋める。右上はボタンが並ぶので、右側はその下から始める。
const SLOTS = ["l1", "r1", "l2", "r2", "l3"] as const;

const SCALE = { S: 0.72, M: 0.88, L: 1 } as const;

/**
 * プレゼントをキャラクターの周りに浮かべて飾る。取得に失敗したら何も出さない（演出なので部屋を止めない）。
 * タップすると品名だけを出す。誰が贈ったかは出さない（部屋に来た全員に見えるため）。
 *
 * 絵はキャラクターの後ろ（3Dキャンバスより奥）に描き、タップを受ける透明なボタンだけを
 * キャンバスの手前に重ねる。両方に同じ置き場所と浮遊アニメーションを当て、同じ描画で
 * 差し込むので動きは揃う。ボタンが無いとタップはキャンバス（なでる操作）に吸われる。
 */
export function GiftDecor() {
  const [items, setItems] = useState<DecorItem[]>([]);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/room-decor")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.items)) setItems(data.items.slice(0, MAX_ITEMS));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (selected === null) return;
    const timer = setTimeout(() => setSelected(null), LABEL_MS);
    return () => clearTimeout(timer);
  }, [selected]);

  if (items.length === 0) return null;

  return (
    <>
      <div className="decor-layer decor-layer--back" aria-hidden="true">
        {items.map((item, i) => (
          <figure key={item.id} className={`decor-slot decor-slot--${SLOTS[i]}`}>
            {/* R2 の署名URLをそのまま出す。Pages では next/image の最適化が使えない */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.url}
              alt=""
              draggable={false}
              className="decor-item"
              style={{ ["--decor-scale" as string]: SCALE[item.size] ?? SCALE.M, animationDelay: `${i * 90}ms` }}
            />
          </figure>
        ))}
      </div>

      <div className="decor-layer decor-layer--front">
        {items.map((item, i) => (
          <button
            key={item.id}
            type="button"
            className={`decor-slot decor-slot--${SLOTS[i]} decor-hit`}
            aria-label={item.content}
            aria-expanded={selected === item.id}
            onClick={() => setSelected((cur) => (cur === item.id ? null : item.id))}
          />
        ))}
        {items.map((item, i) =>
          selected === item.id ? (
            <div key={item.id} className={`decor-anchor decor-slot--${SLOTS[i]}`}>
              <p className="decor-label" role="status">{item.content}</p>
            </div>
          ) : null
        )}
      </div>
    </>
  );
}
