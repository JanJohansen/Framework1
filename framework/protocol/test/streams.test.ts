import { expect, test } from "bun:test";
import { chooseFormat, readPiece, whyNotLinked, writePiece } from "../src/index.ts";

test("a piece keeps its marks, its time and its content", () => {
  const written = writePiece({ data: new Uint8Array([1, 2, 3]), ts: 1798034701000.5, canStart: true, isStartData: false, isEnd: true });
  expect(written.length).toBe(12);
  expect(readPiece(written)).toEqual({ data: new Uint8Array([1, 2, 3]), ts: 1798034701000.5, canStart: true, isStartData: false, isEnd: true });
});

test("something shorter than the beginning of a piece is not one", () => {
  expect(readPiece(new Uint8Array(8))).toBeUndefined();
});

test("a piece can be read from the middle of a larger buffer", () => {
  const written = writePiece({ data: new Uint8Array([7]), ts: 5, canStart: false, isStartData: true, isEnd: false });
  const larger = new Uint8Array(30);
  larger.set(written, 11);
  expect(readPiece(larger.subarray(11, 11 + written.length))).toMatchObject({ data: new Uint8Array([7]), ts: 5, isStartData: true });
});

const low = { audio: "pcm-s16", sampleRate: 16000, channels: 1 };
const high = { audio: "pcm-s16", sampleRate: 48000, channels: 1 };

test("the first format that is wanted and offered is chosen", () => {
  expect(chooseFormat([high, low], [low, high])).toEqual(high);
  expect(chooseFormat([{ audio: "opus" }, low], [low, high])).toEqual(low);
  expect(chooseFormat([{ audio: "opus" }], [low, high])).toBeUndefined();
});

test("a wanted format can leave out what makes no difference, and gets the whole of what is offered", () => {
  expect(chooseFormat([{ audio: "pcm-s16" }], [{ ...low, complete: true }])).toEqual({ ...low, complete: true });
});

test("one that says nothing about its formats takes any", () => {
  expect(chooseFormat([low], undefined)).toEqual(low);
  expect(chooseFormat(undefined, [high])).toEqual(high);
  expect(chooseFormat(undefined, undefined)).toEqual({});
});

const audio = (...formats: object[]) => ({ type: "audio@1", ...(formats.length > 0 && { formats }) });
const stream = (valueType: unknown) => ({ portType: "stream", valueType }) as const;

test("a stream is linked only to a stream with a common format", () => {
  expect(whyNotLinked(stream(audio(low, high)), stream(audio(high)) as never)).toBeUndefined();
  expect(whyNotLinked(stream("audio@1"), stream(audio(high)) as never)).toBeUndefined();
  expect(whyNotLinked(stream(audio(low)), stream(audio(high)) as never)).toBe("They have no format in common");
  expect(whyNotLinked(stream("video@1"), stream("audio@1") as never)).toBe("One is video, and the other is sound");
});

test("a stream and something else are not linked", () => {
  expect(whyNotLinked(stream("audio@1"), { portType: "state", valueType: "json@1" })).toBe("A stream can only go to an input that takes a stream");
  expect(whyNotLinked(stream("audio@1"), {})).toBe("A stream can only go to an input that takes a stream");
  expect(whyNotLinked({ portType: "state", valueType: "json@1" }, stream("audio@1") as never)).toBe("The input takes a stream");
  expect(whyNotLinked({ portType: "event" }, stream("audio@1") as never)).toBe("The input takes a stream");
});
