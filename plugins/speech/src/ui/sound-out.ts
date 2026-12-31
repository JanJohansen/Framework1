import type { IncomingStream } from "@f1/sdk";

/** A sound that is heard in this browser. */
export interface Playing {
  /** Finished when all of it has been heard, or it was stopped. */
  readonly ended: Promise<void>;
  stop(): void;
}

/** How far ahead of what is heard a sound begins, in seconds, so that a piece that comes a little late is no gap. */
const lead = 0.1;

/** A page is silent until its user has clicked or pressed a key. */
const mayPlay = () => navigator.userActivation?.hasBeenActive ?? true;

/**
 * Plays a stream of samples of 16 bits in one channel. What comes is put right after what came before. `isLive` is for one that goes on for as long as the page is open: what
 * comes before the browser may play anything, which is when the user has clicked on the page, is then left out instead of being heard too late.
 */
export function playStream(stream: IncomingStream, sampleRate: number, { isLive = false } = {}): Playing {
  // With the sample rate of the stream, since the pieces would otherwise be converted one by one, which is heard as clicks between them.
  const context = new AudioContext({ sampleRate });
  const { promise: ended, resolve } = Promise.withResolvers<void>();
  let next = 0;
  let waiting = 0;
  let hasAll = false;
  let isStopped = false;

  function stop() {
    if (isStopped) return;
    isStopped = true;
    removeEventListener("pointerdown", wake);
    removeEventListener("keydown", wake);
    stream.close();
    void context.close();
    resolve();
  }
  const stopWhenHeard = () => {
    if (hasAll && waiting === 0) stop();
  };
  const wake = () => void context.resume();
  addEventListener("pointerdown", wake);
  addEventListener("keydown", wake);
  wake();

  stream.onPiece(({ data, isEnd }) => {
    if (isStopped) return;
    const samples = new Int16Array(data.slice().buffer, 0, data.length >> 1);
    if (samples.length > 0 && !(isLive && !mayPlay())) {
      const buffer = context.createBuffer(1, samples.length, sampleRate);
      const channel = buffer.getChannelData(0);
      samples.forEach((sample, place) => (channel[place] = sample / 32768));
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      if (next < context.currentTime) next = context.currentTime + lead;
      source.start(next);
      next += buffer.duration;
      waiting++;
      source.onended = () => {
        waiting--;
        stopWhenHeard();
      };
    }
    if (isEnd && !isLive) hasAll = true;
    stopWhenHeard();
  });
  stream.onClosed(() => {
    hasAll = true;
    stopWhenHeard();
  });
  return { ended, stop };
}
