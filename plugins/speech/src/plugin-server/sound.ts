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
 * Changes the sample rate of a sound that comes in pieces, with a straight line between the samples. When the rate becomes a whole number of times lower, each new
 * sample is the average of those that it replaces, since high tones would otherwise become noise. Make a new one for each sound, since it remembers the end of the
 * last piece.
 */
export function createResampler(from: number, to: number): (piece: Uint8Array) => Uint8Array {
  if (from === to) return (piece) => piece;
  if (from % to === 0) return createAverager(from / to);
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

/** Makes one sample of so many. What is left of a piece is used with the next one. */
function createAverager(count: number): (piece: Uint8Array) => Uint8Array {
  let left: Uint8Array = new Uint8Array();
  return (piece) => {
    const all = joined([left, piece]);
    const used = all.length - (all.length % (count * bytesPerSample));
    left = all.slice(used);
    return withOneChannel(all.subarray(0, used), count);
  };
}

/** The largest number of a sample, and so the loudest there is. */
const fullScale = 32767;
const fromDecibels = (decibels: number) => 10 ** (decibels / 20);
/** How loud speech is after `normalized`, and the highest that a single sample may be, both compared with the loudest there is. */
const normalLoudness = fullScale * fromDecibels(-20);
const highestSample = fullScale * fromDecibels(-1);
/** What is more quiet than this is silence. */
const silence = fullScale * fromDecibels(-60);

/**
 * Makes speech as loud as it should be, whether it was quiet or loud. All of it is changed equally much, so that it sounds as before. It becomes less loud than
 * that when its highest sample would otherwise be distorted. Silence is left as it is.
 */
export function normalized({ data, sampleRate }: Sound): Sound {
  const samples = samplesOf(data);
  const loudness = loudnessOfSpeech(samples, Math.max(1, Math.round(sampleRate / 20)));
  if (loudness === 0) return { data, sampleRate };
  const highest = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  const gain = Math.min(normalLoudness / loudness, highestSample / highest);
  return { data: bytesOf(samples.map((sample) => Math.round(sample * gain))), sampleRate };
}

/** The effective value of the parts where somebody speaks. Pauses are left out, since a recording with many of them would otherwise seem quiet. It is 0 when all is silent. */
function loudnessOfSpeech(samples: Int16Array, partLength: number): number {
  const powers: number[] = [];
  for (let start = 0; start < samples.length; start += partLength) {
    const part = samples.subarray(start, start + partLength);
    powers.push(part.reduce((sum, sample) => sum + sample * sample, 0) / part.length);
  }
  const average = (list: readonly number[]) => (list.length === 0 ? 0 : list.reduce((sum, power) => sum + power, 0) / list.length);
  const heard = powers.filter((power) => power > silence ** 2);
  // A pause is 10 dB below the average, as in the standard for loudness, ITU-R BS.1770. That is a tenth of the power.
  const pause = average(heard) / 10;
  return Math.sqrt(average(heard.filter((power) => power > pause)));
}

/** In bytes, of a WAV file from `writeWav`. */
export const headerLength = 44;
/** The largest number that a WAV file can say, which programs take for a length that is not known. */
const unknownLength = 0xffffffff;

/** The start of a WAV file. Without the length of the sound in bytes, more can come for as long as it takes. */
export function wavHeader(sampleRate: number, length?: number): Uint8Array<ArrayBuffer> {
  const file = new Uint8Array(headerLength);
  const view = new DataView(file.buffer);
  const text = (place: number, letters: string) => file.set(new TextEncoder().encode(letters), place);
  text(0, "RIFF");
  view.setUint32(4, length === undefined ? unknownLength : headerLength - 8 + length, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, length ?? unknownLength, true);
  return file;
}

/** A WAV file, which the models read. */
export const writeWav = ({ data, sampleRate }: Sound): Uint8Array<ArrayBuffer> => joined([wavHeader(sampleRate, data.length), data]);

/** Whether a file is as `writeWav` writes it, with one channel of 16-bit samples and nothing between its header and the sound. */
export function isPlainWav(file: Uint8Array): boolean {
  if (file.length < headerLength) return false;
  const expected = wavHeader(0, 0);
  // The lengths and the sample rate can be anything.
  const isFree = (place: number) => (place >= 4 && place < 8) || (place >= 24 && place < 32) || place >= 40;
  return expected.every((byte, place) => isFree(place) || file[place] === byte);
}

/** Reads a file for which `isPlainWav` is true. */
export function readWav(file: Uint8Array): Sound {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  return { data: file.subarray(headerLength), sampleRate: view.getUint32(24, true) };
}
