import { expect, test } from "bun:test";
import type { HistoryChange } from "../src/history/storage.ts";
import { createUnsavedChanges } from "../src/history/unsaved-changes.ts";

const ages = { everyEntry: 30, eachHour: 0, eachDay: 0 };
const state = (ts: number, value: number): HistoryChange => ({ op: "state", address: "a/b:outputs.c", ts, value, now: ts });
const event = (ts: number): HistoryChange => ({ op: "event", address: "a/b:outputs.d", ts, data: ts });
const fail = () => {
  throw new Error("The disk is full");
};

function savedFrom(unsaved: ReturnType<typeof createUnsavedChanges>): readonly HistoryChange[] {
  let saved: readonly HistoryChange[] = [];
  unsaved.saveWith((changes) => (saved = changes));
  return saved;
}

test("what could not be saved comes again with the next, in order, and only until it has been saved", () => {
  const unsaved = createUnsavedChanges();
  unsaved.add([state(1, 1)]);
  expect(() => unsaved.saveWith(fail)).toThrow("The disk is full");
  unsaved.add([state(2, 2)]);
  expect(savedFrom(unsaved)).toEqual([state(1, 1), state(2, 2)]);
  expect(savedFrom(unsaved)).toEqual([]);
});

test("when there are too many, the latest of each port is left, after a gap", () => {
  const unsaved = createUnsavedChanges(5);
  const recorded: HistoryChange = { op: "record", address: "a/b:outputs.c", form: "number", ages };
  unsaved.add([recorded, state(1, 1), event(2), state(3, 3), event(4), state(5, 5)]);
  expect(savedFrom(unsaved)).toEqual([
    recorded,
    { op: "unknown", address: "a/b:outputs.c", ts: 1 },
    state(5, 5),
    { op: "unknown", address: "a/b:outputs.d", ts: 2 },
    { op: "known", address: "a/b:outputs.d", ts: 4 },
  ]);
});
