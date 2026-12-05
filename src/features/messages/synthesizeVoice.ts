import { synthesizeSpeech } from "../tts/speech";
import { TalkStyle } from "./messages";

export const synthesizeVoice = synthesizeSpeech;

export function synthesizeVoiceApi(message: string, speakerX: number, speakerY: number, style: TalkStyle, _apiKey: string) {
  return synthesizeSpeech(message, speakerX, speakerY, style);
}
