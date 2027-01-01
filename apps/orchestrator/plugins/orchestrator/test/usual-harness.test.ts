import { expect, test } from "bun:test";
import { usualHarness } from "../src/ui/usual-harness.ts";

const harness = (usable: boolean) => ({ outputs: { usable: { value: usable, ts: 1 } } }) as never;

test("a new agent begins with the simple harness, whichever harness connected first", () => {
  expect(usualHarness({ "pi/type": harness(true), "simple-harness/type": harness(true) })).toBe("simple-harness");
  expect(usualHarness({})).toBe("simple-harness");
});

test("it begins with one that can be used, and never with one that cannot", () => {
  expect(usualHarness({ "pi/type": harness(false), "simple-harness/type": harness(true) })).toBe("simple-harness");
  expect(usualHarness({ "simple-harness/type": harness(false), "pi/type": harness(true), "codex/type": harness(true) })).toBe("codex");
  expect(usualHarness({ "pi/type": harness(false) })).toBe("simple-harness");
});
