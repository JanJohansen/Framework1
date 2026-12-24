import { expect, test } from "bun:test";
import { createUnsent } from "../src/unsent.ts";

// What is seen from outside is tested with a hub, in packages/test-hub/test/without-contact.test.ts. There, both have the same clock.

const before = { outputs: { level: { value: 1, ts: 1000 } } };
const after = { outputs: { level: { value: 3, ts: 3000 } } };

test("only a time from the clock here is corrected with that of F1", () => {
  const unsent = createUnsent();
  unsent.begin([["a", before]], []);
  unsent.addValue("a", "level", { value: 2 }, before.outputs.level);
  unsent.addValue("a", "level", { value: 3, ts: 3000 }, { value: 2 });
  const hourAhead = Date.now() + 3_600_000;
  const [first, corrected, ofAuthor, last] = unsent.finish([["a", after]], hourAhead) as { data: any }[];
  expect(first).toEqual({ op: "set", address: "a", data: before } as never);
  expect(Math.abs(corrected!.data.outputs.level.ts - hourAhead)).toBeLessThan(100);
  expect(ofAuthor!.data.outputs.level).toEqual({ value: 3, ts: 3000 });
  expect(last).toEqual({ op: "set", address: "a", data: after } as never);
});

test("nothing is kept while there is contact, and an object without changes is only announced", () => {
  const unsent = createUnsent();
  unsent.addValue("a", "level", { value: 2 }, before.outputs.level);
  unsent.begin([["a", before]], []);
  expect(unsent.finish([["a", before]], Date.now())).toEqual([{ op: "set", address: "a", data: before }]);
});

test("an object that is removed and announced again has none of what it lost before", () => {
  const unsent = createUnsent();
  unsent.begin([["a", before]], []);
  for (let value = 2; value < 1100; value++) unsent.addValue("a", "level", { value }, { value: value - 1 });
  unsent.removeObject("a");
  unsent.addObject("a", after);
  unsent.addValue("a", "level", { value: 4, ts: 4000 }, after.outputs.level);
  expect(unsent.finish([["a", after]], Date.now())).toHaveLength(3);
});
