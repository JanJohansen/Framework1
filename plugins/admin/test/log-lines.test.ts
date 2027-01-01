import { expect, test } from "bun:test";
import { filtered, filtersOf, withLatest, withNew, type LogLine } from "../src/ui/log-lines.ts";

const line = (ts: number, text = `line ${ts}`, source = "f1/app", isError = false): LogLine => ({ ts, source, isError, text });
const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, place) => line(from + place));
const times = (lines: readonly LogLine[]) => lines.map(({ ts }) => ts);

test("what is known already is not added again after a lost connection", () => {
  const known = withNew(withLatest([], numbers(1, 8)), [line(9)]);
  expect(known.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(withLatest(known, numbers(3, 9))).toEqual(known);
  const later = withLatest(known, numbers(3, 12));
  expect(times(later)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  expect(later.at(-1)!.number).toBe(12);
});

test("the same line that is written again is not taken for the one before", () => {
  const same = (count: number) => Array.from({ length: count }, () => line(5, "again"));
  const known = withLatest([], [line(1), ...same(1)]);
  expect(withLatest(known, [line(1), ...same(3)]).length).toBe(4);
});

test("when nothing that is known is left, the latest lines replace it, and count as new", () => {
  const later = withLatest(withLatest([], numbers(1, 3)), numbers(50, 52));
  expect(times(later)).toEqual([50, 51, 52]);
  expect(later[0]!.number).toBe(4);
  expect(times(withLatest(withLatest([], numbers(1, 3)), []))).toEqual([1, 2, 3]);
});

test("only the latest 2000 lines are kept", () => {
  const all = withNew(withLatest([], numbers(1, 1999)), numbers(2000, 2005));
  expect([all.length, all[0]!.ts, all.at(-1)!.ts]).toEqual([2000, 6, 2005]);
});

test("the log is filtered by the source and by stdout or stderr", () => {
  const lines = [line(1), line(2, "dark", "plugin/lamp", true), line(3, "light", "plugin/lamp"), line(4, "new", "f1/update")];
  const [source, output] = filtersOf(lines, (id) => id.toUpperCase());
  expect(source!.values.map(({ name, count }) => `${name} ${count}`)).toEqual(["F1/APP 1", "F1/UPDATE 1", "PLUGIN/LAMP 2"]);
  expect(output!.values.map(({ value, count }) => `${value} ${count}`)).toEqual(["stdout 3", "stderr 1"]);
  expect(filtered(lines, {})).toBe(lines);
  expect(times(filtered(lines, { source: ["plugin/lamp", "f1/app"] }))).toEqual([1, 2, 3]);
  expect(times(filtered(lines, { source: ["plugin/lamp"], output: ["stderr"] }))).toEqual([2]);
});
