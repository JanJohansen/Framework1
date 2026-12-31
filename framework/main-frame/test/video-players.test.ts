import { afterAll, expect, spyOn, test } from "bun:test";
import type { IncomingStream, StreamPiece } from "@f1/sdk";

/** In a browser, reading `buffered` fails when the video has let go of the buffer. Here it is counted. */
class MadeUpBuffer extends EventTarget {
  updating = false;
  isRemoved = false;
  readsAfterRemoval = 0;
  get buffered() {
    if (this.isRemoved) this.readsAfterRemoval++;
    return { length: 0 };
  }
  appendBuffer() {
    this.updating = true;
  }
}
let buffer: MadeUpBuffer | undefined;
class MadeUpSource extends EventTarget {
  static isTypeSupported = () => true;
  addSourceBuffer = () => (buffer = new MadeUpBuffer());
}

// The player looks for it when it is loaded.
const browser = globalThis as { MediaSource?: unknown };
const before = browser.MediaSource;
browser.MediaSource = MadeUpSource;
/** The tests are checked without the types of a browser, which the file of the player needs. It is therefore found only when the test runs. */
type PlayParts = (stream: IncomingStream, video: EventTarget, listeners: { shown(ts: number): void; failed(problem: string): void }) => { stop(): void };
const file: string = "../src/controls/video-players.ts";
const { playParts } = (await import(file)) as { playParts: PlayParts };
let source: EventTarget;
const createAddress = spyOn(URL, "createObjectURL").mockImplementation((made) => ((source = made as unknown as EventTarget), "blob:made-up"));
const revokeAddress = spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
afterAll(() => {
  createAddress.mockRestore();
  revokeAddress.mockRestore();
  if (before === undefined) delete browser.MediaSource;
  else browser.MediaSource = before;
});

const box = (type: string, ...content: number[][]): number[] => {
  const inside = content.flat();
  const size = inside.length + 8;
  return [0, 0, size >>> 8, size & 255, ...new TextEncoder().encode(type), ...inside];
};
const picture = box("avc1", Array<number>(78).fill(0), box("avcC", [1, 0x64, 0, 0x29]));
const startData = new Uint8Array(box("moov", box("trak", box("mdia", box("minf", box("stbl", box("stsd", [0, 0, 0, 0, 0, 0, 0, 1], picture)))))));

test("a video that is stopped while a part is being read does not touch what the browser has let go of", () => {
  let send!: (piece: StreamPiece) => void;
  const stream = { onPiece: (listener: typeof send) => void (send = listener) } as unknown as IncomingStream;
  const video = Object.assign(new EventTarget(), { removeAttribute() {}, load: () => void (buffer!.isRemoved = true) });
  const problems: string[] = [];
  const player = playParts(stream, video, { shown() {}, failed: (problem) => problems.push(problem) });
  source.dispatchEvent(new Event("sourceopen"));
  send({ data: startData, ts: 0, isStartData: true } as StreamPiece);
  expect(buffer!.updating).toBe(true);

  player.stop();
  // The browser had this one waiting already.
  buffer!.dispatchEvent(new Event("updateend"));
  expect(buffer!.isRemoved).toBe(true);
  expect(buffer!.readsAfterRemoval).toBe(0);
  expect(problems).toEqual([]);
});
