import type { Manner, RealModelState } from "../types/index.ts";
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
  /** The state of the model on the computer that it is used on. `undefined` when that computer has an older F1, which does not tell. */
  stateOf(model: string): RealModelState | undefined;
  /** Loads the model before it is needed. Finished when it can be used. */
  load(model: string): Promise<void>;
}
