import { irodoriTts, TtsBusyError } from "./irodori";
import { voicevoxTts } from "../voicevox/voicevox";
import { TalkStyle } from "../messages/messages";

/**
 * 発話音声の合成窓口。
 *
 * 主系: Irodori-TTS（自宅の bot-tan-tts、botたんの声 bottan_qc2）
 * 予備: VOICEVOX（/api/voicevox。その先で tts.quest にもフォールバックする）
 *
 * Irodori は会話LLMと GPU を共有しているため、混雑時に 503 やタイムアウトになることがある。
 * 失敗したらしばらく Irodori を呼ばずに VOICEVOX を使い、毎回タイムアウトを待たせないようにする。
 */
const IRODORI_SKIP_MS = 60 * 1000;
let irodoriSkipUntil = 0;

export async function synthesizeSpeech(
  message: string,
  speakerX: number,
  speakerY: number,
  style: TalkStyle
): Promise<{ audio: string }> {
  if (Date.now() >= irodoriSkipUntil) {
    try {
      return await irodoriTts(message, speakerX, speakerY, style);
    } catch (e) {
      // 同時リクエストの拒否は障害ではない。VOICEVOX に回すと声が混ざるので、そのまま返す
      if (e instanceof TtsBusyError) throw e;
      irodoriSkipUntil = Date.now() + IRODORI_SKIP_MS;
      console.warn(
        `[TTS] Irodori failed; using VOICEVOX for the next ${IRODORI_SKIP_MS / 1000}s:`,
        e
      );
    }
  }
  return voicevoxTts(message, speakerX, speakerY, style);
}
