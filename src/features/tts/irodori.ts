import { splitText, joinWav } from "./wav";
import { TalkStyle } from "../messages/messages";

// /api/tts 側のタイムアウト(20秒)より少し長くし、サーバーの応答が返らない場合の保険にする
const CLIENT_TIMEOUT_MS = 25000;
let isFetching = false;

/** 別の合成が進行中で受け付けられなかった（フォールバックせずに呼び出し元へ返すべきエラー） */
export class TtsBusyError extends Error {
  constructor() {
    super("TTS is busy. Please wait a moment.");
    this.name = "TtsBusyError";
  }
}

export async function irodoriTts(
  message: string,
  speakerX: number, // Kept for signature compatibility
  speakerY: number, // Unused
  style: TalkStyle  // Voice is configured on the TTS server
) {
  // 二重リクエスト防止（GPU を占有しないよう同時に1件だけ合成する）
  if (isFetching) {
    console.warn("TTS request rejected: another request is currently in progress");
    throw new TtsBusyError();
  }

  isFetching = true;

  try {
    const chunks = splitText(message);
    const buffers: ArrayBuffer[] = [];
    for (const text of chunks) {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`TTS proxy error: ${res.status}`);
      buffers.push(await res.arrayBuffer());
    }
    const blob = new Blob([joinWav(buffers)], { type: "audio/wav" });

    const audioUrl = URL.createObjectURL(blob);
    return { audio: audioUrl };
  } finally {
    isFetching = false;
  }
}
