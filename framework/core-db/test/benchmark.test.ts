import { expect, test } from "bun:test";
import { measureCoreDb } from "../benchmark/measure.ts";
import { measureHistory } from "../benchmark/measure-history.ts";
import { summarise, writeResult, type Measurement } from "../benchmark/result.ts";

const computer = { processor: "A processor", memory: "16 GB", system: "A system, Bun 1.0" };

test("the numbers are the median, the 99th percentile and the slowest", () => {
  const times = Array.from({ length: 1000 }, (_, index) => 1000 - index);

  expect(summarise(times)).toEqual({ median: 500, almostAll: 990, slowest: 1000 });
  expect(summarise([7])).toEqual({ median: 7, almostAll: 7, slowest: 7 });
});

test("a result shows each measurement next to its target, and says what was missed", () => {
  const measurements: Measurement[] = [
    { name: "New values", unit: "changes per second", target: 10_000, numbers: { median: 150_000, almostAll: 20_000, slowest: 9_000 } },
    { name: "New query", unit: "ms", target: 10, numbers: { median: 0.1234, almostAll: 2.5, slowest: 10 } },
  ];

  const text = writeResult({ date: "2026-12-24", commit: "abc1234", computer, measurements });

  expect(text).toContain("## 2026-12-24, commit abc1234");
  expect(text).toContain("A processor, 16 GB of memory. A system, Bun 1.0.");
  expect(text).toContain("| New values, changes per second | At least 10,000 | 150,000 | 20,000 | **9,000** |");
  expect(text).toContain("| New query, ms | At most 10 | 0.12 | 2.5 | 10 |");
});

test("the benchmark runs, here with a small home", async () => {
  const measurements = [...(await measureCoreDb({ objects: 500, queries: 20, changes: 200, newQueries: 20 })), ...(await measureHistory({ ports: 5, entries: 200 }))];

  expect(measurements.length).toBeGreaterThanOrEqual(8);
  for (const { numbers } of measurements) {
    for (const number of Object.values(numbers)) expect(number).toBeGreaterThan(0);
  }
});
