import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openHistoryStorage } from "../src/history/storage.ts";
import { summarise, type Measurement } from "./result.ts";

export interface HistoryAmounts {
  ports: number;
  /** How many entries each port has, spread over 60 days. */
  entries: number;
}

/** A large home with a value every half hour on 1,000 ports, which is 2.9 million entries. */
export const largeHistory: HistoryAmounts = { ports: 1000, entries: 2880 };

const day = 24 * 3_600_000;
const savedAtOnce = 1000;
/** Filling the file goes faster with more at a time, and is not measured. */
const filledAtOnce = 50_000;

/**
 * Fills a file with history and measures the storage. It is measured on the thread that it runs on. In daily use that is not the
 * thread of the server, so these times are how long others have to wait for an answer about history, and never for a live change.
 */
export async function measureHistory({ ports, entries }: HistoryAmounts): Promise<Measurement[]> {
  const folder = await mkdtemp(join(tmpdir(), "f1-benchmark-"));
  const now = Date.now();
  const start = now - 60 * day;
  const storage = openHistoryStorage(join(folder, "history.sqlite"), start);
  const addressOf = (port: number) => `benchmark/sensor-${port}:outputs.temperature`;

  const time = (work: () => void) => {
    const before = performance.now();
    work();
    return performance.now() - before;
  };

  const ages = { everyEntry: 30, eachHour: 365, eachDay: 1825 };
  storage.save(Array.from({ length: ports }, (_, port) => ({ op: "record", address: addressOf(port), form: "number", ages })));
  const every = (60 * day) / entries;
  const changesFrom = (first: number, count: number) =>
    Array.from({ length: count }, (_, index) => {
      const number = first + index;
      const ts = Math.floor(start + Math.floor(number / ports) * every);
      return { op: "state" as const, address: addressOf(number % ports), ts, value: 20 + Math.sin(number) * 5, now: ts };
    });
  const all = ports * entries;
  const measured = Math.min(100 * savedAtOnce, Math.floor(all / 2));
  for (let first = 0; first < all - measured; first += filledAtOnce) storage.save(changesFrom(first, Math.min(filledAtOnce, all - measured - first)));
  const savingTimes: number[] = [];
  for (let first = all - measured; first < all; first += savedAtOnce) savingTimes.push(time(() => storage.save(changesFrom(first, Math.min(savedAtOnce, all - first)))));

  const compactingTimes: number[] = [];
  for (let isMore = true; isMore; ) compactingTimes.push(time(() => (isMore = storage.compactNext(now))));
  const timesOf = (request: object) => Array.from({ length: Math.min(ports, 200) }, (_, port) => time(() => storage.read(addressOf(port), request, now)));

  const measurements: Measurement[] = [
    { name: "Saving 1,000 entries", unit: "ms", target: 100, numbers: summarise(savingTimes) },
    { name: "Compacting 30 days of one port", unit: "ms", target: 100, numbers: summarise(compactingTimes) },
    { name: "Reading the history of a day", unit: "ms", target: 10, numbers: summarise(timesOf({ seconds: 24 * 3600 })) },
    { name: "Reading 60 days as 500 entries", unit: "ms", target: 100, numbers: summarise(timesOf({ from: start, maxEntries: 500 })) },
  ];
  storage.close(now);
  await rm(folder, { recursive: true, force: true });
  return measurements;
}
