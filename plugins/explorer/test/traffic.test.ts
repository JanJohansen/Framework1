import { expect, test } from "bun:test";
import { bytesText, graphPoints, graphSeconds, sampleOf, summaryOf, withSample, type TrafficSample } from "../src/ui/traffic.ts";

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

test("the graph keeps the last seconds, and the newest sample is the last", () => {
  let samples: TrafficSample[] = [];
  for (let second = 0; second < graphSeconds + 5; second++) samples = withSample(samples, { at: second, messages: 1, bytes: second });
  expect(samples.length).toBe(graphSeconds);
  expect(samples[0]!.at).toBe(5);
  expect(samples.at(-1)!.at).toBe(graphSeconds + 4);
});

test("the graph is drawn from the right edge, scaled to the largest value, and starts at the right when few samples are there", () => {
  const one = graphPoints([{ at: 1, messages: 1, bytes: 50 }], 100, 10);
  expect(one).toBe(`${(100).toFixed(1)},0.0`);

  const two = graphPoints(
    [
      { at: 1, messages: 1, bytes: 50 },
      { at: 2, messages: 1, bytes: 100 },
    ],
    (graphSeconds - 1) * 10,
    10,
  );
  expect(two.split(" ")).toEqual([`${((graphSeconds - 2) * 10).toFixed(1)},5.0`, `${((graphSeconds - 1) * 10).toFixed(1)},0.0`]);
});

test("an empty graph draws nothing", () => {
  expect(graphPoints([], 100, 10)).toBe("");
});
