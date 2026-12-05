# Irodori-TTS を主系に戻す（2026-12-06）

## アプリの動作

ブラウザ → `synthesizeSpeech()`（`src/features/tts/speech.ts`）

1. 主系: POST `/api/tts` → `https://tts.suibari.com/synthesize` → bot-tan-tts（Irodori-TTS）。
   声はサーバ既定の `bottan_qc2`（Qwen3-TTS で設計した botたんのオリジナル音声）。
2. 失敗時（503/429/タイムアウト/接続不可/認証未設定）: `/api/voicevox`（VOICEVOX 話者8、春日部つむぎ）。
   その先は従来どおり tts.quest にフォールバックする。
   失敗後60秒は Irodori を呼ばずに VOICEVOX を使い、毎回タイムアウトを待たせない。
3. 同時リクエストの拒否（`TtsBusyError`）はフォールバックしない（声が混ざるのを防ぐ）。

- `/api/tts` の合成タイムアウトは 90 秒 → 20 秒に短縮（bot-tan-tts はモデル常駐 `TTS_IDLE_UNLOAD_S=0`）。
- keep-alive は `/api/tts-health` と `/api/voicevox-health` の両方を4分おきに呼ぶ。
- Access トークン: `CF_ACCESS_CLIENT_*_TTS` が未設定または空文字なら `CF_ACCESS_CLIENT_*_VOICEVOX` を使う。
  （以前は `??` だったため、`.env` に空の `CF_ACCESS_CLIENT_SECRET_TTS=` があると認証未設定扱いになっていた）
- クレジット: Irodori-TTS、botたんの声（Qwen3-TTS で設計）、代替時の VOICEVOX:春日部つむぎ。

## 既知のリスク

- bot-tan-tts と llama-convo（Gemma 4 26B-A4B、nagi_space・bot-tan-convo が使用）は同じ RTX 5060 Ti に載っている。
  LLM 利用中は合成が遅延・503 になり、VOICEVOX の声に切り替わることがある。
- 2026-12-06 時点で `nvidia-smi` が Driver/library version mismatch のため VRAM 使用量を確認できていない（再起動で解消見込み）。

## 本番反映

- Pages の production/preview に `TTS_DOMAIN` と Access トークン（TTS 用、または既存の VOICEVOX 用）があることを確認する。
- デプロイ後、`/api/tts-health` の `primary=true` と、会話で botたんの声が鳴ることを確認する。
- 戻す場合は、このリリースの前のデプロイにロールバックする（VOICEVOX 経路はそのまま残っている）。

以下は過去の履歴。

---

# VOICEVOX の再利用

現在、このアプリは `/api/voicevox`（speaker=8、春日部つむぎ）と
`/api/voicevox-health` を使用する。前者は VOICEVOX の `/audio_query` →
`/synthesis`、後者は `/version` を呼ぶ。主系が失敗した場合は従来どおり
VOICEVOX の tts.quest API にフォールバックする。
`/api/tts` と `/api/tts-health` は引き続き Irodori 専用として残す。
このアプリから Irodori の合成・常駐確認は呼ばない。

再公開時は以下を反映する（このリポジトリの変更だけでは本番設定は変わらない）。

- VOICEVOX をポート 10101 で起動し、`/version` が応答することを確認する。
- `ops/cloudflared-tts.yml` の VOICEVOX ingress を Tunnel に反映する。
- 削除された `voicevox.suibari.com` の Tunnel 向け DNS レコードを復元する。
- VOICEVOX ホストの Cloudflare Access とサービス・トークンの許可を確認する。
- Pages の production/preview に `.env.example` の `VOICEVOX_DOMAIN` と
  `CF_ACCESS_CLIENT_ID_VOICEVOX` / `CF_ACCESS_CLIENT_SECRET_VOICEVOX` を設定する。
- デプロイ後に `/api/voicevox-health` の `primary=true` と音声再生を確認する。

以下は Irodori 移行時点の履歴であり、現在のルーティングではない。

---

# お部屋の Irodori 移行（2026-09-27）

## 反映状況

- 本番 https://room.bot-tan.com にデプロイ済み。デプロイURL: https://8a6dd36a.chatvrm-bot-tan.pages.dev
- `tts.suibari.com` のCNAMEを既存トンネルに登録し、ユーザーが既存VOICEVOX用Accessアプリの保護対象に追加済み。
- `/etc/cloudflared/config.yml`（`~/.cloudflared/config.yml`へのリンク）は `ops/cloudflared-tts.yml` と一致。cloudflaredの再起動完了。
- `tts.suibari.com/health` と `/synthesize` を `127.0.0.1:10110` に転送。`/unload` などは公開しない。
- `voicevox.suibari.com` の転送ルールは削除済み。旧ホストは末尾の404ルールに一致する。
- 旧 `voicevox.suibari.com` のDNSレコードはユーザーが削除済み。名前解決できなくなったこと、および `tts.suibari.com` の名前解決と本番ヘルスチェックの成功を確認済み。
- VOICEVOXコンテナは下記の既存依存があるため、停止も再起動ポリシー変更もしていない。

## アプリの動作

ブラウザ → POST /api/tts {text} → https://tts.suibari.com/synthesize → bot-tan-tts。
声はサーバ既定の tsumugi。300文字を超える文は分割し、24kHz/mono/16bit PCM WAVを結合する。
初回読み込みを含めて各合成を90秒まで待つ。GPU不足などで503なら既存の画面のエラー処理へ戻り、外部VOICEVOXへは送らない。
/api/tts-health は /health を呼ぶだけで、GPUモデルをロードしない。
旧 /api/voicevox と /api/voicevox-health はキャッシュ済みクライアント向けの互換入口で、処理はIrodoriへ委譲する。

Pages本番では既存の `CF_ACCESS_CLIENT_ID_VOICEVOX` と `CF_ACCESS_CLIENT_SECRET_VOICEVOX` を引き続き使用。
新しい `CF_ACCESS_CLIENT_ID_TTS` / `CF_ACCESS_CLIENT_SECRET_TTS` を設定した場合はそちらを優先する。
接続先は `TTS_DOMAIN`、未設定なら `tts.suibari.com`。旧 `VOICEVOX_DOMAIN` は使用しない。
previewには認証情報を自動複製していない。previewを使う場合は `.env.example` の設定が必要。
トークンはブラウザへ渡さない。クレジットはIrodori-TTSと参照音声VOICEVOX:春日部つむぎを記載する。

Cloudflare Workersではfetchの `redirect: "error"` が使用できないため、`manual` とHTTPステータス確認でリダイレクトを拒否する。

## 検証結果

- `node --test tests/tts.test.cjs`: 8件成功。文字分割、PCM結合、入力検証、認証必須、合成、失敗時処理、ヘルスチェック、旧API互換。
- `npx tsc --noEmit`、`npm run build`、`npm run pages:build`: 成功。既存のNext設定・React Hooksなどの警告あり。
- `wrangler pages dev` でWorkers実行環境からAccessへ接続できることを確認。
- 本番 `/api/tts-health/`: primary=true。
- 本番 `/api/tts/`: HTTP 200、約1.1秒、24kHz/mono/16bitのWAV（3.56秒）を取得。
- 認証なしの `tts.suibari.com/health`: Accessの403。
- cloudflared ingress validate成功。旧ホストおよび `/unload` は404ルールに一致。

## VOICEVOX停止を保留した根拠

| 利用元 | 確認した依存 |
| --- | --- |
| tenori-sts.service（稼働中） | tenori-bot-tan/.env の VOICEVOX_URL=http://127.0.0.1:10101、services.py が audio_query/synthesis を呼ぶ |
| bot-tan-youtuber（有効な定期実行） | .env の VOICEVOX_URL=http://localhost:10101、common/voice.py。pipeline、quiz、liveタイマーが存在 |
| calendar-server.service（稼働中） | TTS_ENGINE=irodoriだが、未ロード/GPU不足/合成失敗時はVOICEVOXへフォールバック |
| bot-tan-tts.service（稼働中） | server.py の voicevox_speech_seconds が10101のaudio_queryで時間補正。TTS_VOICEVOX_URLを空にすれば無効化可能だが品質が変わる |

他にも旧ChatVRMやアーカイブに参照コードがあるが、稼働依存とは区別した。
VOICEVOXコンテナの直近ログでもaudio_queryの利用を確認したため、「他アプリが使わない」という停止条件は未成立。
上記依存を移行して確認後、`docker update --restart=no voicevox` と `docker stop voicevox` で停止できる。
Compose再作成で常駐が復活しないよう、bot-tan-youtuber/setup/voicevox-compose.ymlも併せて見直す。

## 復旧用情報

- トンネル設定のバックアップ: `/home/suibari/.cloudflared/config.before-tts-20260927-162620.yml`
- 移行前のPagesデプロイID: `a3cecd9d-5b83-404d-acae-b03a215858fa`
- 戻す場合は旧DNSとAccess保護を確保し、トンネル設定をバックアップから戻してcloudflaredを再起動後、Pagesを移行前へロールバックする。
- 他ホスト（feed、latestfromfollows、skyputter-api）の転送設定は維持している。
