import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Entry } from "@orchestrator/sdk";
import { openLog, type Log } from "../src/plugin-server/log.ts";

let log: Log;
beforeEach(() => void (log = openLog(":memory:")));
afterEach(() => log.close());

const entry = (id: string, number: number, start = number * 1000, end?: number): Entry & { number: number } => ({ id, number, type: "tool", start, title: `Tool ${id}`, ...(end !== undefined && { end }) });
const developer = { agent: "made-up/agent/developer-1", session: "one" };
const tester = { agent: "made-up/agent/tester-1", session: "two", task: "orchestrator/task-7" };
const ids = (wanted: Parameters<Log["read"]>[0]) => log.read(wanted).entries.map(({ id }) => id);

test("an entry that ends stays one entry, in the place where it began", () => {
  log.save(entry("a", 1), developer);
  log.save(entry("b", 2, 2000, 2000), developer);
  const ended = log.save(entry("a", 3, 1000, 3000), developer);
  expect(ended).toMatchObject({ id: "a", end: 3000, number: 3, position: 1, ...developer });
  expect(ids({})).toEqual(["a", "b"]);
  expect(log.lastNumber(developer.agent, "one")).toBe(3);
  expect(log.lastNumber(developer.agent, "another")).toBe(0);
});

test("an older version of an entry does not replace a newer one", () => {
  log.save(entry("a", 3, 1000, 3000), developer);
  expect(log.save(entry("a", 1), developer)).toMatchObject({ number: 3, end: 3000 });
});

test("entries are read by agent, session, task and time", () => {
  log.save(entry("a", 1, 1000, 1500), developer);
  log.save(entry("b", 1, 2000), tester);
  log.save(entry("c", 2, 3000, 3500), developer);
  expect(ids({ agent: developer.agent })).toEqual(["a", "c"]);
  expect(ids({ session: "two" })).toEqual(["b"]);
  expect(ids({ task: "orchestrator/task-7" })).toEqual(["b"]);
  // What had not ended by then was going on in the period too.
  expect(ids({ from: 2500, to: 2600 })).toEqual(["b"]);
  expect(ids({ from: 1500, to: 3000 })).toEqual(["a", "b"]);
});

test("a long log is read some at a time, from the end", () => {
  for (let number = 1; number <= 1000; number++) log.save(entry(`e${number}`, number, number, number), developer);
  const last = log.read({ limit: 3 });
  expect(last).toMatchObject({ hasEarlier: true, entries: [{ id: "e998" }, { id: "e999" }, { id: "e1000" }] });
  expect(ids({ limit: 2, before: last.entries[0]!.position })).toEqual(["e996", "e997"]);
  expect(log.read({ limit: 10, before: 3 })).toMatchObject({ hasEarlier: false, entries: [{ id: "e1" }, { id: "e2" }] });
  expect(log.read({ limit: 100_000 }).entries).toHaveLength(500);
});

test("what never ended in a session that is over gets the time of the last thing that is known", () => {
  log.save(entry("a", 1, 1000), developer);
  log.save(entry("b", 2, 2000, 4000), developer);
  log.save(entry("c", 1, 9000), tester);
  expect(log.openSessions()).toEqual([developer, tester]);
  log.endOpen(developer.agent, developer.session);
  expect(log.read({ agent: developer.agent }).entries[0]).toMatchObject({ id: "a", end: 4000 });
  expect(log.openSessions()).toEqual([tester]);
});

test("old entries are removed, and no position is used again", () => {
  log.save(entry("a", 1, 1000, 1000), developer);
  log.save(entry("b", 2, 2000, 2000), developer);
  expect(log.removeBefore(5000)).toBe(2);
  expect(log.save(entry("c", 3, 6000, 6000), developer).position).toBe(3);
});
