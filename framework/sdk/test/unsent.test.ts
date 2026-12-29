import { expect, test } from "bun:test";
import { createUnsent } from "../src/unsent.ts";

// What is seen from outside is tested with a hub, in framework/test-hub/test/without-contact.test.ts.

const before = { outputs: { level: { value: 1, ts: 1000 } } };
const after = { outputs: { level: { value: 3, ts: 3000 } } };
const setTo = (data: object) => ({ op: "set", address: "a", data });
const valueAt = (value: unknown, ts: number) => ({ op: "patch", address: "a", data: { outputs: { level: { value, ts } } } });
const pressedAt = (ts: number) => ({ op: "emit", address: "a:outputs.pressed", data: "short", ts });

test("what has no time from the author gets that of the clock of F1", () => {
  const unsent = createUnsent(() => 2000);
  unsent.begin([["a", before]], []);
  unsent.addValue("a", "level", { value: 2 }, before.outputs.level);
  unsent.addValue("a", "level", { value: 3, ts: 3000 }, { value: 2 });
  expect(unsent.messages([["a", after]])).toEqual([setTo(before), valueAt(2, 2000), valueAt(3, 3000), setTo(after)] as never);
});

test("nothing is kept while there is contact, and an object without changes is only announced", () => {
  const unsent = createUnsent(() => 2000);
  unsent.addValue("a", "level", { value: 2 }, before.outputs.level);
  unsent.begin([["a", before]], []);
  expect(unsent.messages([["a", before]])).toEqual([setTo(before)] as never);
});

test("if the contact is lost again before F1 has got everything, all of it is sent again", () => {
  const unsent = createUnsent(() => 2000);
  unsent.begin([["a", before]], ["a:outputs.pressed"]);
  unsent.addValue("a", "level", { value: 2 }, before.outputs.level);
  unsent.addEvent("a", "pressed", "short", 2100);
  unsent.messages([["a", after]]);
  unsent.begin([["a", after]], []);
  unsent.addValue("a", "level", { value: 3, ts: 3000 }, { value: 2 });
  expect(unsent.messages([["a", after]])).toEqual([setTo(before), valueAt(2, 2000), pressedAt(2100), valueAt(3, 3000), setTo(after)] as never);
  // It happened before F1 had asked for the event again.
  unsent.addEvent("a", "pressed", "short", 3100);
  expect(unsent.done()).toEqual([pressedAt(3100)] as never);
  unsent.begin([["a", after]], []);
  expect(unsent.messages([["a", after]])).toEqual([setTo(after)] as never);
});

test("an object that is removed and announced again has none of what it lost before", () => {
  const unsent = createUnsent(() => 2000);
  unsent.begin([["a", before]], []);
  for (let value = 2; value < 1100; value++) unsent.addValue("a", "level", { value }, { value: value - 1 });
  unsent.removeObject("a");
  unsent.addObject("a", after);
  unsent.addValue("a", "level", { value: 4, ts: 4000 }, after.outputs.level);
  expect(unsent.messages([["a", after]])).toEqual([setTo(after), valueAt(4, 4000), setTo(after)] as never);
});
