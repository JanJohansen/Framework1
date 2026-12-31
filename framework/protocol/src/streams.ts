/** Describes what is in a stream, such as `{ audio: "pcm-s16", sampleRate: 48000, channels: 1 }`. F1 only compares them. With `complete: true`, a receiver that is too slow is disconnected instead of losing something. */
export interface StreamFormat {
  readonly [property: string]: unknown;
}

/** One message of a stream. */
export interface StreamPiece {
  readonly data: Uint8Array;
  /** When it was recorded, in milliseconds since 1970 in UTC. */
  readonly ts: number;
  /** Whether a receiver can begin with it. In a compressed video, only some pieces are whole pictures. */
  readonly canStart: boolean;
  /** Whether it is what a receiver needs before anything else, such as the settings of a decoder. */
  readonly isStartData: boolean;
  /** Whether nothing more belongs to it, such as when somebody has finished speaking. The stream stays open, and the content can be empty. */
  readonly isEnd: boolean;
}

/** The marks and the timestamp, which every piece begins with. */
const headerLength = 9;
const marks = { canStart: 1, isStartData: 2, isEnd: 4 } as const;

/** Writes a piece as it is sent. */
export function writePiece({ data, ts, ...given }: StreamPiece): Uint8Array<ArrayBuffer> {
  const written = new Uint8Array(headerLength + data.length);
  written[0] = (given.canStart ? marks.canStart : 0) | (given.isStartData ? marks.isStartData : 0) | (given.isEnd ? marks.isEnd : 0);
  new DataView(written.buffer).setFloat64(1, ts);
  written.set(data, headerLength);
  return written;
}

/** Reads a piece, or returns `undefined` for something that is too short to be one. The content is not copied. */
export function readPiece(written: Uint8Array): StreamPiece | undefined {
  if (written.length < headerLength) return undefined;
  const mark = written[0]!;
  return {
    data: written.subarray(headerLength),
    ts: new DataView(written.buffer, written.byteOffset).getFloat64(1),
    canStart: (mark & marks.canStart) !== 0,
    isStartData: (mark & marks.isStartData) !== 0,
    isEnd: (mark & marks.isEnd) !== 0,
  };
}

/**
 * The first of the wanted formats that is offered, or `undefined` if there is none. A wanted one can leave out what makes no difference, and what is offered then
 * decides. Without a list, one side takes anything.
 */
export function chooseFormat(wanted: readonly StreamFormat[] | undefined, offered: readonly StreamFormat[] | undefined): StreamFormat | undefined {
  if (offered === undefined) return wanted === undefined ? {} : wanted[0];
  if (wanted === undefined) return offered[0];
  for (const format of wanted) {
    const found = offered.find((each) => Object.entries(format).every(([property, value]) => each[property] === value));
    if (found) return found;
  }
  return undefined;
}
