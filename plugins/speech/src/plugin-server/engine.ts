import type { Manner } from "../types/index.ts";
import type { Sound } from "./sound.ts";

/** Something to be said. */
export interface Utterance extends Manner {
  readonly text: string;
}

/** What a voice is made of, as the models need it. */
export interface VoiceRecording {
  /** A WAV file on this computer. */
  readonly recording: string;
  readonly recordingText: string;
}

/** What speaks and hears, for the nodes and the page, which do not know where the models are. */
export interface Engine {
  /** Gives the sound in pieces, as soon as they are made. `recording` is a voice that is not saved yet. */
  speak(utterance: Utterance, signal: AbortSignal, recording?: VoiceRecording): AsyncIterable<Sound>;
  hear(model: string, sound: Sound): Promise<string>;
}
