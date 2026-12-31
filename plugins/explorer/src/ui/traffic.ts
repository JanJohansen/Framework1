/**
 * The traffic of a program, for its card in Programs: the numbers per second, and a graph of the last minute. The page keeps
 * one sample for each value that F1 sends, which is at most once a second and only when it has changed, and the graph begins when Programs is opened.
 */

/** How many seconds the graph shows. */
export const graphSeconds = 60;
const graphMs = graphSeconds * 1000;

/** Messages and bytes per second in one direction. */
export interface Rate {
  readonly messages: number;
  readonly bytes: number;
}

/** What F1 says of a client's traffic: per second, from the client and to it. */
export interface TrafficRates {
  readonly from: Rate;
  readonly to: Rate;
}

/** One value of the graph: the messages and bytes per second in both directions, and when it arrived. */
export interface TrafficSample {
  /** Milliseconds since 1970 in UTC. */
  readonly at: number;
  readonly messages: number;
  readonly bytes: number;
}

/** The sample of one value that F1 sent, with both directions added up. */
export function sampleOf(rates: TrafficRates, at: number): TrafficSample {
  return { at, messages: rates.from.messages + rates.to.messages, bytes: rates.from.bytes + rates.to.bytes };
}

/**
 * The samples with a new one at the end. Those from before the graph begins are left out, except the last of them, since F1 sends a rate only when it
 * is another one than before.
 */
export function withSample(samples: readonly TrafficSample[], sample: TrafficSample): TrafficSample[] {
  const start = sample.at - graphMs;
  return [...samples.filter((_, index) => (samples[index + 1] ?? sample).at > start), sample];
}

/** Whether anything has been sent within what the graph shows. Each rate holds until the next. */
export function hasTraffic(samples: readonly TrafficSample[], now: number): boolean {
  return samples.some(({ messages, bytes }, index) => (messages > 0 || bytes > 0) && (samples[index + 1]?.at ?? now) >= now - graphMs);
}

/** The numbers in words, such as `12 messages a second, 3.4 kB a second`. `undefined` when F1 has not sent any yet. */
export function summaryOf(rates: TrafficRates | undefined): string | undefined {
  if (rates === undefined) return undefined;
  const { messages, bytes } = sampleOf(rates, 0);
  return `${messages} ${messages === 1 ? "message" : "messages"} a second, ${bytesText(bytes)} a second`;
}

/** Bytes in the largest unit that keeps the number readable: `512 B`, or `3.4 kB`. */
export function bytesText(bytes: number): string {
  return bytes < 1000 ? `${bytes} B` : `${(bytes / 1000).toFixed(1)} kB`;
}

/**
 * The points of a line that is the graph of the last seconds before `now`, as the `points` attribute of an SVG polyline. The right edge is now, and each
 * rate holds until the next. The height follows the largest of the bytes shown, with a minimum so that nothing is drawn as a flat line on zero.
 */
export function graphPoints(samples: readonly TrafficSample[], width: number, height: number, now: number): string {
  // A sample can have arrived since `now` was read.
  const end = Math.max(now, samples.at(-1)?.at ?? now);
  const start = end - graphMs;
  const spans = samples
    .map(({ at, bytes }, index) => ({ from: Math.max(at, start), to: samples[index + 1]?.at ?? end, bytes }))
    .filter(({ to }) => to >= start);
  const largest = Math.max(1, ...spans.map(({ bytes }) => bytes));
  const pointOf = (at: number, bytes: number) => `${(((at - start) / graphMs) * width).toFixed(1)},${(height - (bytes / largest) * height).toFixed(1)}`;
  return spans.flatMap(({ from, to, bytes }) => [pointOf(from, bytes), pointOf(to, bytes)]).join(" ");
}
