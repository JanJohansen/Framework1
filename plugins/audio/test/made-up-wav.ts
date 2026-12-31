/** A WAV file with these frames, each with one number from -1 to 1 for each channel. */
export function madeUpWav(frames: readonly (readonly number[])[], { sampleRate = 48000, bits = 16, isFloat = false, extra = false } = {}): Uint8Array<ArrayBuffer> {
  const channels = frames[0]!.length;
  const sampleLength = bits / 8;
  const length = frames.length * channels * sampleLength;
  // A part that a reader does not know, with an odd length.
  const before = extra ? 12 : 0;
  const file = new Uint8Array(44 + before + length);
  const view = new DataView(file.buffer);
  const text = (place: number, letters: string) => file.set(new TextEncoder().encode(letters), place);
  text(0, "RIFF");
  view.setUint32(4, file.length - 8, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, isFloat ? 3 : 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * sampleLength, true);
  view.setUint16(32, channels * sampleLength, true);
  view.setUint16(34, bits, true);
  if (extra) {
    text(36, "LIST");
    view.setUint32(40, 3, true);
  }
  text(36 + before, "data");
  view.setUint32(40 + before, length, true);
  frames.flat().forEach((value, place) => {
    const at = 44 + before + place * sampleLength;
    if (isFloat) view.setFloat32(at, value, true);
    else if (bits === 8) view.setUint8(at, value * 128 + 128);
    else if (bits === 16) view.setInt16(at, value * 2 ** 15, true);
    else if (bits === 24) {
      view.setUint16(at, (value * 2 ** 23) & 0xffff, true);
      view.setInt8(at + 2, (value * 2 ** 23) >> 16);
    } else view.setInt32(at, value * 2 ** 31, true);
  });
  return file;
}

/** One with the same number all the time. */
export const steadyWav = (seconds: number, value = 0.5): Uint8Array<ArrayBuffer> => madeUpWav(Array.from({ length: seconds * 48000 }, () => [value]));

/** The samples of what a player gives, left and right after each other. */
export const samplesOf = (data: Uint8Array): Int16Array => new Int16Array(data.slice().buffer);
