# プレゼントを部屋に飾る（第1段階）

贈られたものを自宅のワーカー（`~/work/bot-tan-room-worker`）が画像生成サイドカー（`~/work/bot-tan-imagegen`、MOSS + suibari LoRA + cutout）に描かせて透過PNGにし、
部屋に来た全員に見える位置に最大5枠・7日間飾る。

## 流れ

1. `/api/gift`：審査（Gemini）と同じ呼び出しで、英語の見た目の描写 `visual`、持てるか `holdable`、大きさ `size` を受け取り、
   `gifts` に `decor_*` として保存する。描写があれば `decor_status=pending`、なければ `none`。**← 実装済み**
2. 自宅ワーカー（bot-tan-room-worker の `decor/worker.py`、10分おきの systemd timer）：`pending` を新しい順に最大3枚描き、R2 の `decor/<id>.png` に置いて `ready`（+7日）にする。**← 実装済み**
3. `/api/room-decor`：飾り中の新しい5件を `{ items: [{ id, url, content, size }] }` で返す（R2 の署名URL、1時間）。**← 実装済み**
   贈り主（did）は返さない。
4. 部屋の表示（`src/components/room/GiftDecor.tsx`）。**← 実装済み**
   キャラクターの後ろに不揃いに浮かべ、タップで品名だけを4秒出す。
   絵は3Dキャンバスの奥、タップを受ける透明ボタンはキャンバスの手前（UIの奥）に置き、同じ浮遊アニメーションで重ねている。

描写を自宅の gemma-4-12B ではなく Gemini に作らせるのは、12B が「めんだこ」「モンブラン」「ラ・フランス」を取り違えたため（2026-12-07 の試し生成）。
審査と同じ呼び出しなので API の呼び出し回数は増えない。

## DB（bsky-affirmative-bot の drizzle で管理）

`affirmative_bot.gifts` に次の列が必要。`status` は bot の「紹介済みか」の管理に使っているので別にする。

| 列 | 型 | 用途 |
|---|---|---|
| `decor_visual` | text null | 英語の描写（画像生成の材料） |
| `decor_holdable` | boolean null | 手に持たせる演出（第2段階）で使う |
| `decor_size` | text null | S / M / L |
| `decor_status` | text not null default `'none'` | none / pending / generating / ready / failed / hidden |
| `decor_image_key` | text null | R2 のキー |
| `decor_display_until` | timestamp null | 飾る期限（ready にした時刻 + 7日） |
| `decor_attempts` | integer not null default 0 | 生成の試行回数 |

DB の変更は bsky-affirmative-bot のブランチ `suibari/gift-decor-columns`（`0113_gifts_decor.sql`）。

## 本番反映の順番

1. bsky-affirmative-bot：マージして本番DBに `drizzle:push`（列の追加）。
   **これより先に bot-tan-room をデプロイすると、PostgREST が未知の列を拒否して、すべてのプレゼントの保存が 500 になる。**
2. bot-tan-room：デプロイ（`/api/gift` が `decor_*` を書き始め、`/api/room-decor` が空の一覧を返す）。
3. bot-tan-room-worker（ローカルの git のみ）：マージし、`~/.config/bot-tan-decor/env` を置いて `decor-worker.timer` を有効にする（README の手順）。
   bot-tan-imagegen は変更しない（頼まれた絵を描くだけ。画風や期間などお部屋の都合はワーカーが持つ）。
   R2 のキーには、バケットへの書き込み権限が要る。
4. 確認：プレゼントを1つ贈り、10分ほどで部屋に浮かぶこと。`journalctl -u decor-worker` に `ready` が出ること。

`hidden` は問題のある絵をすぐ外すため。自動承認で運用し、問題が出たら PATCH で `hidden` にする。

## 画風（試し生成の結果）

物だけを描かせると suibari LoRA が効かずほぼ写真になる。プロンプトの先頭を
`suibari style. A cute hand-drawn sticker illustration with thick dark outlines and simple flat colors.` にし、
ネガティブに `photo, photorealistic, realistic, 3d render, letters, words, writing, logo, brand name` を入れる。
白いフチのおかげで cutout の `conflict` はほぼ0。1枚約80秒（5070 Ti）。合図の語「suibari」が文字として描かれることがある。

## 注意

- 品名と絵は部屋に来た全員に見える。誰が贈ったかは出さない（ヘルプとプレゼントの説明にもそう書いてある）。
- `.room-bottom` の外枠はタップを素通しする（左右の空白にある飾りをタップできるように）。
