/**
 * The traffic of a program, for its card in Programs: the numbers per second, and a graph of the last few seconds. The page keeps
 * one sample for each value that F1 sends, which is at most once a second, and the graph begins when Programs is opened.
 */

/** How many seconds the graph shows. */
export const graphSeconds = 40;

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

/** The samples with a new one at the end. Only the last `graphSeconds` are kept, so the graph is always the last seconds. */
export function withSample(samples: readonly TrafficSample[], sample: TrafficSample): TrafficSample[] {
  return [...samples, sample].slice(-graphSeconds);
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
 * The points of a line that is the graph of the samples, as the `points` attribute of an SVG polyline. The newest sample is at the
 * right edge, and the height follows the largest of the bytes shown, with a minimum so that nothing is drawn as a flat line on zero.
 */
export function graphPoints(samples: readonly TrafficSample[], width: number, height: number): string {
  const largest = Math.max(1, ...samples.map(({ bytes }) => bytes));
  const step = width / Math.max(1, graphSeconds - 1);
  const firstIndex = graphSeconds - samples.length;
  return samples
    .map(({ bytes }, index) => {
      const x = (firstIndex + index) * step;
      const y = height - (bytes / largest) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}
