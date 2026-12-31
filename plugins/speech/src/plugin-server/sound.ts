/** Sound as the plugin handles it: 16-bit whole numbers, little-endian, with one channel. */
export interface Sound {
  readonly data: Uint8Array;
  readonly sampleRate: number;
}

const bytesPerSample = 2;

export const secondsOf = ({ data, sampleRate }: Sound): number => data.length / bytesPerSample / sampleRate;

export function joined(pieces: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(pieces.reduce((length, piece) => length + piece.length, 0));
  let place = 0;
  for (const piece of pieces) {
    all.set(piece, place);
    place += piece.length;
  }
  return all;
}

/** The samples of some bytes, which can begin anywhere in their buffer. A half sample at the end is left out. */
const samplesOf = (data: Uint8Array) => new Int16Array(data.slice(0, data.length - (data.length % bytesPerSample)).buffer);
const bytesOf = (samples: Int16Array) => new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);

/** Makes one channel of several. */
export function withOneChannel(data: Uint8Array, channels: number): Uint8Array {
  if (channels === 1) return data;
  const samples = samplesOf(data);
  const mixed = new Int16Array(Math.floor(samples.length / channels));
  for (let place = 0; place < mixed.length; place++) {
    let sum = 0;
    for (let channel = 0; channel < channels; channel++) sum += samples[place * channels + channel]!;
    mixed[place] = sum / channels;
  }
  return bytesOf(mixed);
}

/**
 * Changes the sample rate of a sound that comes in pieces, with a straight line between the samples. That is good enough for a rate that goes up, which is what the
 * models need. Make a new one for each sound, since it remembers the end of the last piece.
 */
export function createResampler(from: number, to: number): (piece: Uint8Array) => Uint8Array {
  if (from === to) return (piece) => piece;
  const step = from / to;
  let last = 0;
  let hasLast = false;
  /** Where the next sample is, counted from the last one of the piece before. */
  let place = 0;
  return (piece) => {
    const samples = samplesOf(piece);
    if (samples.length === 0) return piece;
    if (!hasLast) {
      last = samples[0]!;
      hasLast = true;
    }
    const at = (index: number) => (index === 0 ? last : samples[index - 1]!);
    const made: number[] = [];
    for (; place < samples.length; place += step) {
      const before = Math.floor(place);
      made.push(at(before) + (at(before + 1) - at(before)) * (place - before));
    }
    place -= samples.length;
    last = samples.at(-1)!;
    return bytesOf(Int16Array.from(made));
  };
}

/** A WAV file, which the models read. */
export function writeWav({ data, sampleRate }: Sound): Uint8Array<ArrayBuffer> {
  const file = new Uint8Array(44 + data.length);
  const view = new DataView(file.buffer);
  const text = (place: number, letters: string) => file.set(new TextEncoder().encode(letters), place);
  text(0, "RIFF");
  view.setUint32(4, 36 + data.length, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, data.length, true);
  file.set(data, 44);
  return file;
}

/** Reads a file that `writeWav` has written. */
export function readWav(file: Uint8Array): Sound {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  return { data: file.subarray(44), sampleRate: view.getUint32(24, true) };
}
