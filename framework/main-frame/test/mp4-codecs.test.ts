import { expect, test } from "bun:test";
import { codecsIn } from "../src/controls/mp4-codecs.ts";

const box = (type: string, ...content: (readonly number[])[]): number[] => {
  const inside = content.flat();
  const size = inside.length + 8;
  return [size >>> 24, (size >>> 16) & 255, (size >>> 8) & 255, size & 255, ...new TextEncoder().encode(type), ...inside];
};
const zeros = (count: number) => Array<number>(count).fill(0);
const picture = (type: string, settings: number[]) => box(type, zeros(78), settings);
const sound = (type: string, settings: number[]) => box(type, zeros(28), settings);
const track = (entry: number[]) => box("trak", box("tkhd", zeros(20)), box("mdia", box("minf", box("stbl", box("stsd", [0, 0, 0, 0, 0, 0, 0, 1], entry)))));
const file = (...entries: number[][]) => new Uint8Array([...box("ftyp", zeros(8)), ...box("moov", box("mvhd", zeros(30)), ...entries.map(track))]);

const h264 = picture("avc1", box("avcC", [1, 0x64, 0x00, 0x29, 0xff]));
// The Main profile of level 4, as in the standard for the names.
const h265 = picture("hvc1", box("hvcC", [1, 0x01, 0x60, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 120]));
const aac = sound("mp4a", box("esds", [0, 0, 0, 0, 3, 0x19, 0, 1, 0, 4, 0x11, 0x40, ...zeros(12), 5, 2, 0x11, 0x90]));

test("the codecs are read in the beginning of an MP4", () => {
  expect(codecsIn(file(h264))).toEqual(["avc1.640029"]);
  expect(codecsIn(file(h264, aac))).toEqual(["avc1.640029", "mp4a.40.2"]);
  expect(codecsIn(file(h265))).toEqual(["hvc1.1.6.L120.B0"]);
});

test("lengths that are written with several bytes are read too", () => {
  const long = sound("mp4a", box("esds", [0, 0, 0, 0, 3, 0x80, 0x80, 0x80, 0x22, 0, 1, 0, 4, 0x80, 0x80, 0x80, 0x14, 0x40, ...zeros(12), 5, 0x80, 0x80, 0x80, 2, 0x11, 0x90]));
  expect(codecsIn(file(long))).toEqual(["mp4a.40.2"]);
});

test("what is not an MP4, or is cut off, has no codecs", () => {
  expect(codecsIn(new Uint8Array())).toEqual([]);
  expect(codecsIn(new TextEncoder().encode("This is only a text"))).toEqual([]);
  const whole = file(h264, aac);
  for (let length = 0; length < whole.length; length++) expect(() => codecsIn(whole.subarray(0, length))).not.toThrow();
  expect(codecsIn(new Uint8Array([0, 0, 0, 0, ...new TextEncoder().encode("moov")]))).toEqual([]);
});
