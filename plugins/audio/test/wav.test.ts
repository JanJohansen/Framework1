import { expect, test } from "bun:test";
import { openWav } from "../src/plugin-server/wav.ts";
import { madeUpWav, samplesOf } from "./made-up-wav.ts";

const play = (file: Uint8Array) => [...samplesOf(Buffer.concat([...openWav(file).sound()]))];

test("every type of sample gives the same, and one channel is heard on both sides", () => {
  const frames = [[0], [0.5], [-0.5], [0.25]];
  const expected = [0, 0, 16384, 16384, -16384, -16384, 8192, 8192];
  for (const options of [{ bits: 8 }, { bits: 16 }, { bits: 24 }, { bits: 32 }, { bits: 32, isFloat: true }, { extra: true }]) expect(play(madeUpWav(frames, options))).toEqual(expected);
});

test("stereo stays stereo, and only the first two of more channels are played", () => {
  expect(play(madeUpWav([[0.5, -0.5], [0.25, 0]]))).toEqual([16384, -16384, 8192, 0]);
  expect(play(madeUpWav([[0.5, -0.5, 1, 1]]))).toEqual([16384, -16384]);
});

test("another sample rate is converted, and the length stays", () => {
  expect(play(madeUpWav([[0], [0.5]], { sampleRate: 24000 }))).toEqual([0, 0, 8192, 8192, 16384, 16384, 16384, 16384]);
  expect(play(madeUpWav([[0], [0.5], [0.5], [0.5]], { sampleRate: 96000 }))).toEqual([8192, 8192, 16384, 16384]);
  const second = openWav(madeUpWav(Array.from({ length: 44100 }, () => [0.1]), { sampleRate: 44100 }));
  expect(second.seconds).toBe(1);
  const parts = [...second.sound()];
  expect(parts).toHaveLength(10);
  expect(parts.reduce((sum, { length }) => sum + length, 0)).toBe(48000 * 4);
});

test("something else is refused with a reason, also when it is cut off", () => {
  const file = madeUpWav([[0.5]]);
  const strange = file.slice();
  strange[20] = 6;
  for (const wrong of [new Uint8Array(), new TextEncoder().encode("A letter to somebody"), file.slice(0, 30), strange]) expect(() => openWav(wrong)).toThrow("The WAV file cannot be played");
  // One whose end is missing is played for as long as it goes on.
  expect(openWav(madeUpWav([[0.5], [0.5]]).slice(0, 46)).seconds).toBe(1 / 48000);
});
