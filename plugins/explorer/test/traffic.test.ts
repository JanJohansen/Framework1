import { expect, test } from "bun:test";
import { bytesText, graphPoints, graphSeconds, hasTraffic, sampleOf, summaryOf, withSample, type TrafficSample } from "../src/ui/traffic.ts";

const rates = { from: { messages: 2, bytes: 300 }, to: { messages: 10, bytes: 4100 } };

test("a sample adds both directions up, and the numbers are written in words", () => {
  expect(sampleOf(rates, 5000)).toEqual({ at: 5000, messages: 12, bytes: 4400 });
  expect(summaryOf(rates)).toBe("12 messages a second, 4.4 kB a second");
  expect(summaryOf({ from: { messages: 1, bytes: 0 }, to: { messages: 0, bytes: 0 } })).toBe("1 message a second, 0 B a second");
  expect(summaryOf(undefined)).toBeUndefined();
});

test("bytes are shown in bytes below a thousand, and in kilobytes above", () => {
  expect(bytesText(999)).toBe("999 B");
  expect(bytesText(1000)).toBe("1.0 kB");
});

const second = 1000;

test("only the samples that the graph shows are kept, with the one that held when it begins", () => {
  let samples: TrafficSample[] = [];
  for (let at = 0; at <= graphSeconds + 5; at++) samples = withSample(samples, { at: at * second, messages: 1, bytes: at });
  expect(samples[0]!.at).toBe(5 * second);
  expect(samples.at(-1)!.at).toBe((graphSeconds + 5) * second);
  // F1 sends a rate only when it is another one, so an old one can still be what holds.
  const later = (graphSeconds + 500) * second;
  expect(withSample(samples, { at: later, messages: 0, bytes: 0 }).map(({ at }) => at)).toEqual([(graphSeconds + 5) * second, later]);
});

test("the graph ends now at the right edge, is scaled to the largest value, and each rate holds until the next", () => {
  const samples = [
    { at: 100 * second, messages: 1, bytes: 50 },
    { at: 110 * second, messages: 1, bytes: 100 },
  ];
  // One unit for each second, so that what was 20 seconds ago is 20 from the right edge.
  expect(graphPoints(samples, graphSeconds, 10, 120 * second)).toBe(`${graphSeconds - 20}.0,5.0 ${graphSeconds - 10}.0,5.0 ${graphSeconds - 10}.0,0.0 ${graphSeconds}.0,0.0`);
});

test("what was before the graph begins is not drawn, except as the rate that still holds", () => {
  const samples = [
    { at: 0, messages: 1, bytes: 1000 },
    { at: 10 * second, messages: 0, bytes: 0 },
  ];
  expect(graphPoints(samples, graphSeconds, 10, 500 * second)).toBe(`0.0,10.0 ${graphSeconds}.0,10.0`);
});

test("there is traffic when something was sent in the last minute, and each rate holds until the next", () => {
  const samples = [{ at: 0, messages: 1, bytes: 10 }, { at: 10 * second, messages: 0, bytes: 0 }];
  expect(hasTraffic(samples, 5 * second)).toBe(true);
  expect(hasTraffic(samples, 69 * second)).toBe(true);
  expect(hasTraffic(samples, 71 * second)).toBe(false);
  expect(hasTraffic(samples.slice(0, 1), 500 * second)).toBe(true);
  expect(hasTraffic([], second)).toBe(false);
});

test("an empty graph draws nothing", () => {
  expect(graphPoints([], 100, 10, second)).toBe("");
});
