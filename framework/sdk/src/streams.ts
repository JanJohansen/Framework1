import { F1Error, readPiece, writePiece, type OpenedStream, type StreamFormat, type StreamPiece } from "@f1/protocol";

/** What can be said about a piece that is sent. Without anything, it was recorded now, and a receiver can begin with it. */
export interface PieceOptions {
  /** When it was recorded, in milliseconds since 1970 in UTC. */
  readonly ts?: number;
  /** `false` for a piece that means nothing without those before it, such as most pictures in a compressed video. */
  readonly canStart?: boolean;
  /** `true` for what a receiver needs before anything else, such as the settings of a decoder. Whoever comes later gets the latest of it first. */
  readonly isStartData?: boolean;
  /** `true` when nothing more belongs to it, such as when somebody has finished speaking. */
  readonly isEnd?: boolean;
}

interface OpenStream {
  readonly format: StreamFormat;
  /** Ends it. What has been sent before still arrives. */
  close(): void;
  /** Called once when it has ended, whoever did it. At once if it already has. */
  onClosed(listener: () => void): void;
}

/** A stream that this program sends to. Get one with `sendStream`, or in the function for a stream output of an object that you own. */
export interface OutgoingStream extends OpenStream {
  /** Does nothing when the stream has ended. */
  send(data: Uint8Array, options?: PieceOptions): void;
}

/** A stream that this program receives. Get one with `receiveStream`, or in the function for a stream input of an object that you own. */
export interface IncomingStream extends OpenStream {
  /** Called with each piece. What comes before there is a listener is kept for it. */
  onPiece(listener: (piece: StreamPiece) => void): void;
}

/** Both directions in one, of which the author sees only the right one. */
type AnyStream = OutgoingStream & IncomingStream;

/** Runs a function of the author, whose mistakes must not disturb the connection. */
function callAuthor(run: () => void): void {
  try {
    run();
  } catch (error) {
    console.error(error);
  }
}

/** Connects to a stream that has been opened. `hubUrl` is the address of the hub, and `now` its clock. Finished when it can be used. */
export function connectStream(hubUrl: string, { format, stream }: OpenedStream, now: () => number): Promise<AnyStream> {
  const { promise, resolve, reject } = Promise.withResolvers<AnyStream>();
  const socket = new WebSocket(new URL(stream, hubUrl));
  socket.binaryType = "arraybuffer";
  const closedListeners: (() => void)[] = [];
  const early: StreamPiece[] = [];
  let pieceListener: ((piece: StreamPiece) => void) | undefined;
  let isClosed = false;
  /** Whether everything that came before the end has been given to a listener. */
  let hasToldEnd = false;

  function tellEnd() {
    if (!isClosed || early.length > 0 || hasToldEnd) return;
    hasToldEnd = true;
    for (const listener of closedListeners.splice(0)) callAuthor(listener);
  }

  socket.onopen = () =>
    resolve({
      format,
      send(data, { ts = now(), canStart = true, isStartData = false, isEnd = false } = {}) {
        if (socket.readyState === WebSocket.OPEN) socket.send(writePiece({ data, ts, canStart: canStart && !isStartData, isStartData, isEnd }));
      },
      onPiece(listener) {
        pieceListener = listener;
        for (const piece of early.splice(0)) callAuthor(() => listener(piece));
        tellEnd();
      },
      close() {
        // Whoever leaves does not want what has not been read.
        early.length = 0;
        socket.close();
      },
      onClosed(listener) {
        if (hasToldEnd) callAuthor(listener);
        else closedListeners.push(listener);
      },
    });
  socket.onmessage = ({ data }) => {
    const piece = data instanceof ArrayBuffer ? readPiece(new Uint8Array(data)) : undefined;
    if (!piece) return;
    if (pieceListener) callAuthor(() => pieceListener!(piece));
    else early.push(piece);
  };
  socket.onclose = () => {
    isClosed = true;
    reject(new F1Error("offline", "The stream has ended before it began"));
    tellEnd();
  };
  return promise;
}
