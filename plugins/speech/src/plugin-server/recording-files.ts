import { join } from "node:path";
import { normalized, readWav, writeWav, type Sound } from "./sound.ts";

/** Which recording of a voice is meant. */
export interface RecordingChoice {
  /** The one without noise, and not the original. */
  readonly cleaned: boolean;
  /** With its volume normalized. */
  readonly normalized: boolean;
}

/** Where a recording is, in the folder that `writeRecordings` has filled. The models read it from there. */
export const recordingFile = (folder: string, { cleaned, normalized }: RecordingChoice): string => join(folder, `${cleaned ? "cleaned" : "original"}${normalized ? "-normalized" : ""}.wav`);

/** Saves the recordings of a voice, each as it is and with its volume normalized. */
export async function writeRecordings(folder: string, original: Sound, cleaned?: Sound): Promise<void> {
  await Bun.write(recordingFile(folder, { cleaned: false, normalized: false }), writeWav(original));
  if (cleaned) await Bun.write(recordingFile(folder, { cleaned: true, normalized: false }), writeWav(cleaned));
  await writeNormalized(folder);
}

/** Makes the normalized recordings from the others. By itself, it is for a voice that was saved before F1 could normalize. */
export async function writeNormalized(folder: string): Promise<void> {
  for (const cleaned of [false, true]) {
    const file = Bun.file(recordingFile(folder, { cleaned, normalized: false }));
    if (await file.exists()) await Bun.write(recordingFile(folder, { cleaned, normalized: true }), writeWav(normalized(readWav(await file.bytes()))));
  }
}
