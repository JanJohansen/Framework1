import type { IncomingStream, StreamPiece } from "@f1/sdk";
import { codecsIn } from "./mp4-codecs.ts";

/** Shows the pieces of one stream in an element of the page, until `stop`. `shown` is called with the time of each new picture, and `failed` once, when it cannot go on. */
export interface VideoPlayer {
  stop(): void;
}
interface Listeners {
  shown(ts: number): void;
  failed(problem: VideoProblem): void;
}
/** `codec` is when this browser cannot play what comes, so that another format is worth a try. */
export type VideoProblem = "codec" | "broken";

/** Each piece is a picture. While one is being read, only the latest of the others waits, so that it never falls behind. */
export function playPictures(stream: IncomingStream, image: HTMLImageElement, { shown, failed }: Listeners): VideoPlayer {
  let waiting: StreamPiece | undefined;
  let address: string | undefined;
  let isStopped = false;
  /** So many in a row cannot be read before it is given up. One can have been cut off. */
  const mostBroken = 10;
  let broken = 0;

  async function showNext() {
    const piece = waiting;
    if (!piece || address !== undefined || isStopped) return;
    waiting = undefined;
    // Not a `VideoDecoder` or a canvas, which a page without HTTPS does not have, or which costs more.
    const mine = (address = URL.createObjectURL(new Blob([piece.data as Uint8Array<ArrayBuffer>], { type: "image/jpeg" })));
    image.src = mine;
    const isWhole = await image.decode().then(() => true, () => false);
    URL.revokeObjectURL(mine);
    address = undefined;
    if (isStopped) return;
    broken = isWhole ? 0 : broken + 1;
    if (isWhole) shown(piece.ts);
    else if (broken >= mostBroken) return failed("broken");
    void showNext();
  }

  stream.onPiece((piece) => {
    if (piece.isStartData || piece.data.length === 0) return;
    waiting = piece;
    void showNext();
  });
  return { stop: () => void (isStopped = true) };
}

type AnyMediaSource = typeof MediaSource;
/** An iPhone has only the second. */
const Source = (globalThis as { MediaSource?: AnyMediaSource }).MediaSource ?? (globalThis as { ManagedMediaSource?: AnyMediaSource }).ManagedMediaSource;
export const canPlayParts = Source !== undefined;

/** In seconds. What has been seen is kept no longer. */
const keptBehind = 20;

/** Each piece is a part of an MP4, and its start data says how it is compressed. The picture is kept near the latest that has come. */
export function playParts(stream: IncomingStream, video: HTMLVideoElement, { shown, failed }: Listeners): VideoPlayer {
  const source = new Source!();
  const address = URL.createObjectURL(source);
  const waiting: Uint8Array<ArrayBuffer>[] = [];
  let buffer: SourceBuffer | undefined;
  let isStopped = false;
  /** How long the pieces are, in seconds. What is shown must be at least that far behind, or it would stop until each new one comes. */
  let longestPiece = 0;
  let end = 0;

  const fail = (problem: VideoProblem) => {
    if (isStopped) return;
    stop();
    failed(problem);
  };
  function stop() {
    if (isStopped) return;
    isStopped = true;
    waiting.length = 0;
    video.removeEventListener("error", broken);
    video.removeAttribute("src");
    // Lets go of what it has read.
    video.load();
    URL.revokeObjectURL(address);
  }
  const broken = () => fail("broken");

  function start(data: Uint8Array) {
    const type = `video/mp4; codecs="${codecsIn(data).join(", ")}"`;
    if (codecsIn(data).length === 0 || !Source!.isTypeSupported(type)) return fail("codec");
    if (buffer) return buffer.changeType?.(type);
    buffer = source.addSourceBuffer(type);
    buffer.addEventListener("updateend", () => {
      follow();
      append();
    });
    buffer.addEventListener("error", broken);
  }

  function append() {
    if (isStopped || !buffer || buffer.updating || waiting.length === 0) return;
    try {
      buffer.appendBuffer(waiting.shift()!);
    } catch {
      fail("broken");
    }
  }

  /** Keeps what is shown near the end of what has come, and forgets what is old. */
  function follow() {
    // The browser can have told about a part just before the video was stopped, and what is buffered cannot be read any more.
    if (isStopped) return;
    const { buffered } = buffer!;
    if (buffered.length === 0) return;
    const latest = buffered.end(buffered.length - 1);
    const first = buffered.start(buffered.length - 1);
    if (end > 0 && latest > end) longestPiece = Math.max(latest - end, longestPiece * 0.95);
    end = latest;
    const isOutside = video.currentTime < first || video.currentTime > latest;
    if (isOutside || latest - video.currentTime > 2 * longestPiece + 2) video.currentTime = Math.max(first, latest - Math.max(longestPiece, 0.2));
    // It has no sound until the user wants it, so the browser lets it begin.
    if (video.paused) video.play().catch(() => {});
    if (buffered.start(0) < video.currentTime - 2 * keptBehind && !buffer!.updating) buffer!.remove(0, video.currentTime - keptBehind);
  }

  const early: StreamPiece[] = [];
  let isOpen = false;
  function take({ data, ts, isStartData }: StreamPiece) {
    if (isStopped || data.length === 0) return;
    if (isStartData) start(data);
    if (!buffer || isStopped) return;
    waiting.push(data.slice());
    append();
    if (!isStartData) shown(ts);
  }

  (source as MediaSource).addEventListener("sourceopen", () => {
    isOpen = true;
    for (const piece of early.splice(0)) take(piece);
  }, { once: true });
  video.addEventListener("error", broken);
  // An iPhone demands it for the source that it has.
  video.disableRemotePlayback = true;
  video.src = address;
  stream.onPiece((piece) => (isOpen ? take(piece) : early.push(piece)));
  return { stop };
}
