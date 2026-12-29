import { createCoreDb } from "@f1/core-db";
import { makeUpHome } from "./made-up-home.ts";
import { summarise, type Measurement, type Numbers } from "./result.ts";

export interface Amounts {
  objects: number;
  /** How many different queries are open all the time. */
  queries: number;
  /** How many changes of each type. */
  changes: number;
  /** How many new queries of each type. */
  newQueries: number;
}

/** A speed is measured over this many changes at a time, so that a pause shows up as one slow group. */
const changesInGroup = 100;

/** The amounts that the targets in `docs/design/core-db.md` are for. */
export const targetAmounts: Amounts = { objects: 100_000, queries: 1000, changes: 200_000, newQueries: 300 };

/** Fills a Core DB and measures it through its public interface, like the hub uses it. */
export async function measureCoreDb({ objects, queries, changes, newQueries }: Amounts): Promise<Measurement[]> {
  const coreDb = createCoreDb();
  const home = makeUpHome(objects);
  await home.fill(coreDb);

  const open = new Set<string>();
  while (open.size < queries) open.add(home.usualQuery());
  for (const id of open) await coreDb.openQuery(id);

  /** Makes the changes one at a time, and returns how many milliseconds each took. */
  async function timeChanges(makeChange: () => unknown): Promise<number[]> {
    const times: number[] = [];
    for (let count = 0; count < changes; count++) {
      const { id, owner } = home.someObject();
      const write = { id, from: owner, data: makeChange() };
      const start = performance.now();
      await coreDb.patch(write);
      times.push(performance.now() - start);
    }
    return times;
  }

  /** Opens queries that nobody has open, and returns how many milliseconds it took to get the matches. */
  async function timeNewQueries(makeQuery: () => string): Promise<number[]> {
    const times: number[] = [];
    while (times.length < newQueries) {
      const id = makeQuery();
      if (open.has(id)) continue;
      const start = performance.now();
      await coreDb.openQuery(id);
      await coreDb.get(id);
      times.push(performance.now() - start);
      await coreDb.closeQuery(id);
    }
    return times;
  }

  // What is measured first would otherwise look slow, because the program has not been optimised yet.
  await timeChanges(home.newValue);
  await timeChanges(home.changedObject);

  const valueTimes = await timeChanges(home.newValue);
  const objectTimes = await timeChanges(home.changedObject);
  const measurements: Measurement[] = [
    { name: "New values", unit: "changes per second", target: 10_000, numbers: speeds(valueTimes) },
    { name: "New rooms and names", unit: "changes per second", target: 10_000, numbers: speeds(objectTimes) },
    { name: "From a change to the affected queries", unit: "ms", target: 10, numbers: summarise(objectTimes) },
    { name: "New query like those of a page", unit: "ms", target: 10, numbers: summarise(await timeNewQueries(home.usualQuery)) },
    { name: "New query with 1,000 matches", unit: "ms", target: 10, numbers: summarise(await timeNewQueries(home.circuitQuery)) },
    {
      name: "New query with 1,000 matches among 10,000 candidates",
      unit: "ms",
      target: 10,
      numbers: summarise(await timeNewQueries(home.floorAndMakerQuery)),
    },
  ];
  await coreDb.close();
  return measurements;
}

function speeds(times: number[]): Numbers {
  const groups: number[] = [];
  for (let start = 0; start < times.length; start += changesInGroup) {
    groups.push(times.slice(start, start + changesInGroup).reduce((sum, time) => sum + time, 0));
  }
  const { median, almostAll, slowest } = summarise(groups);
  const perSecond = (milliseconds: number) => (changesInGroup / milliseconds) * 1000;
  return { median: perSecond(median), almostAll: perSecond(almostAll), slowest: perSecond(slowest) };
}
