import { F1Error } from "@f1/sdk";
import { playedFormat } from "../types/index.ts";

/** A WAV file that can be played. Get one from `openWav`. */
export interface Wav {
  readonly seconds: number;
  /** All of it in the format that a player gives, a tenth of a second at a time. */
  sound(): Generator<Uint8Array>;
}

/** What a WAV file says about its samples: whole numbers, or floating point. */
const [wholeNumbers, floatingPoint, seeSubformat] = [1, 3, 0xfffe];
const invalid = (problem: string) => new F1Error("invalid", `The WAV file cannot be played: ${problem}`);

/** Reads whole numbers of 8, 16, 24 and 32 bits, and floating point of 32 and 64. Of more than two channels, the first two are played. */
export function openWav(file: Uint8Array): Wav {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const text = (place: number) => String.fromCharCode(...file.subarray(place, place + 4));
  if (file.length < 12 || text(0) !== "RIFF" || text(8) !== "WAVE") throw invalid("it is something else");
  let format: { type: number; channels: number; sampleRate: number; frameLength: number; bits: number } | undefined;
  let data: { start: number; length: number } | undefined;
  for (let place = 12; place + 8 <= file.length && !data; ) {
    const [name, length, start] = [text(place), view.getUint32(place + 4, true), place + 8];
    if (name === "fmt " && start + 16 <= file.length) {
      const type = view.getUint16(start, true);
      const hasSubformat = type === seeSubformat && length >= 26 && start + 26 <= file.length;
      format = { type: hasSubformat ? view.getUint16(start + 24, true) : type, channels: view.getUint16(start + 2, true), sampleRate: view.getUint32(start + 4, true), frameLength: view.getUint16(start + 12, true), bits: view.getUint16(start + 14, true) };
    }
    // A program that did not know the length when it began has written one that is too large.
    if (name === "data") data = { start, length: Math.min(length, file.length - start) };
    // Each part begins at an even place.
    place = start + length + (length % 2);
  }
  if (!format || !data) throw invalid("a part of it is missing");
  const { type, channels, sampleRate, frameLength, bits } = format;
  const sampleLength = bits / 8;
  const read = readerOf(view, type, bits);
  if (!read || channels === 0 || sampleRate === 0 || frameLength < channels * sampleLength) throw invalid(`it has samples of a type that is not supported (${type}, ${bits} bits)`);

  const frames = Math.floor(data.length / frameLength);
  const { start } = data;
  const sampleAt = (frame: number, channel: number) => read(start + Math.min(frame, frames - 1) * frameLength + Math.min(channel, channels - 1) * sampleLength);
  const step = sampleRate / playedFormat.sampleRate;
  /** With a lower sample rate than that of the file, the average of what it replaces, since high tones would otherwise become noise. Otherwise a straight line between two samples. */
  function valueAt(place: number, channel: number): number {
    const first = Math.floor(place);
    if (step <= 1) return sampleAt(first, channel) + (sampleAt(first + 1, channel) - sampleAt(first, channel)) * (place - first);
    const last = Math.max(first + 1, Math.floor(place + step));
    let sum = 0;
    for (let frame = first; frame < last; frame++) sum += sampleAt(frame, channel);
    return sum / (last - first);
  }

  return {
    seconds: frames / sampleRate,
    *sound() {
      const all = Math.floor(frames / step);
      const most = playedFormat.sampleRate / 10;
      for (let done = 0; done < all; done += most) {
        const samples = new Int16Array(Math.min(most, all - done) * playedFormat.channels);
        for (let place = 0; place < samples.length; place++) {
          const value = valueAt((done + (place >> 1)) * step, place & 1);
          samples[place] = Math.max(-32768, Math.min(32767, Math.round(value * 32768)));
        }
        yield new Uint8Array(samples.buffer);
      }
    },
  };
}

/** Reads one sample as a number from -1 to 1. */
function readerOf(view: DataView, type: number, bits: number): ((place: number) => number) | undefined {
  if (type === floatingPoint && bits === 32) return (place) => view.getFloat32(place, true);
  if (type === floatingPoint && bits === 64) return (place) => view.getFloat64(place, true);
  if (type !== wholeNumbers) return undefined;
  if (bits === 8) return (place) => (view.getUint8(place) - 128) / 128;
  if (bits === 16) return (place) => view.getInt16(place, true) / 2 ** 15;
  if (bits === 24) return (place) => (view.getUint16(place, true) + view.getInt8(place + 2) * 2 ** 16) / 2 ** 23;
  if (bits === 32) return (place) => view.getInt32(place, true) / 2 ** 31;
  return undefined;
}
