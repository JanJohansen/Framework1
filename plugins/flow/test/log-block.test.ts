import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { completeSettings, blockTypeOf, problemWithSettings } from "../src/types/block-types.ts";
import { lineTime } from "../src/ui/looks/log.ts";
import { block, linked, problemOf, startFlows, theSwitch, type RunningFlows } from "./running-flows.ts";

// The block that keeps what scripts write.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());

type Lines = Record<string, { ts: number; text: string }>;
/** Subscribes as a page does. */
function linesOf(id: string) {
  const lines = flows.browser.subscribe(`${id}:outputs._lines.value`);
  const texts = () => Object.values((lines.data ?? {}) as Lines).map(({ text }) => text);
  return {
    texts,
    async until(...wanted: string[]) {
      while (JSON.stringify(texts()) !== JSON.stringify(wanted)) await Bun.sleep(1);
    },
  };
}
const script = (id: string, code: string) => block(id, "script", { calls: [{ name: "say", valueType: "string@1" }], code });
const toLog = linked("n1.log > log.write()");

test("it has what a script writes, also what setup writes the first time, and the same line twice", async () => {
  const flow = await flows.runFlow([script("n1", `function setup() { log("Started"); log("Started"); calls.say.onCall((text) => log("Said", text)); }`), block("log", "log")], toLog);
  const log = linesOf(`${flow}/log`);
  await log.until("Started", "Started");
  await flows.browser.call(`${flow}/n1:calls.say`, { value: "hello" });
  await log.until("Started", "Started", "Said hello");
});

test("what setup writes is held back when F1 has not asked for the log yet", async () => {
  const announce = flows.plugin.announce.bind(flows.plugin) as (name: string, object: { type: readonly unknown[] }) => unknown;
  // Nothing else gets to do anything before the thread has run the script, so its lines come before the question.
  const spy = spyOn(flows.plugin, "announce").mockImplementation(((name: string, object: { type: readonly unknown[] }) => {
    if (object.type.includes("link@1")) Bun.sleepSync(500);
    return announce(name, object);
  }) as never);
  const flow = await flows.runFlow([script("n1", `function setup() { log("First"); log("Second"); }`), block("log", "log")], toLog);
  expect(spy).toHaveBeenCalled();
  await linesOf(`${flow}/log`).until("First", "Second");
});

test("any event with a value can be written, and what is not a text is JSON", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "set-value", { value: 40 }), block("log", "log")], linked("source.chosen > log.write()", "n1.sent > log.write()"));
  const log = linesOf(`${flow}/log`);
  flows.home.switch.emit("chosen", "party");
  await log.until("party");
  await flows.browser.call(`${flow}/n1:calls.send`);
  await log.until("party", "40");
  await flows.browser.call(`${flow}/log:calls.write`, { value: { a: 1 } });
  await flows.browser.call(`${flow}/log:calls.write`, { value: "x".repeat(2000) });
  await log.until("party", "40", '{"a":1}', `${"x".repeat(999)}…`);
});

test("it keeps the latest lines, also when nobody looks, when the flow is deployed again, and while it is disabled", async () => {
  const nodes = (lines: number) => [block("log", "log", { lines })];
  const flow = await flows.runFlow(nodes(12));
  const write = (text: string) => flows.browser.call(`${flow}/log:calls.write`, { value: text });
  const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, place) => String(from + place));
  for (const text of numbers(1, 15)) await write(text);
  const log = linesOf(`${flow}/log`);
  await log.until(...numbers(4, 15));
  await write("16");
  await log.until(...numbers(5, 16));
  // One that is lowered removes the first lines also for those who look already.
  await flows.redraw(flow, nodes(10));
  await log.until(...numbers(7, 16));
  await flows.browser.call(`${flow}:calls.setDisabled`, { value: true });
  await linesOf(`${flow}/log`).until(...numbers(7, 16));
  expect(await problemOf(write("17"))).toContain('has no call "write" right now');
});

test("clearing removes the lines for everybody, and those that come afterwards are there", async () => {
  const flow = await flows.runFlow([theSwitch, block("log", "log")], linked("source.chosen > log.write()", "source.pressed > log.clear()"));
  const [log, other] = [linesOf(`${flow}/log`), linesOf(`${flow}/log`)];
  flows.home.switch.emit("chosen", "before");
  await log.until("before");
  flows.home.switch.emit("pressed");
  await Promise.all([log.until(), other.until()]);
  // Also when all of it happens before anything has been sent.
  flows.home.switch.emit("chosen", "lost");
  flows.home.switch.emit("pressed");
  flows.home.switch.emit("chosen", "after");
  await log.until("after");
});

test("the lines are not saved, so they are gone when the engine starts again, also for those who look", async () => {
  const flow = await flows.runFlow([block("log", "log")]);
  const log = linesOf(`${flow}/log`);
  await flows.browser.call(`${flow}/log:calls.write`, { value: "one" });
  await flows.browser.call(`${flow}/log:calls.write`, { value: "two" });
  await log.until("one", "two");
  expect(JSON.stringify(await flows.object(`${flow}/log`))).not.toContain("two");
  await flows.restartEngine();
  await log.until();
  while ((await problemOf(flows.browser.call(`${flow}/log:calls.write`, { value: "three" }))) !== "nothing") await Bun.sleep(1);
  await log.until("three");
});

test("the time is written as the setting says", () => {
  const time = new Date(2026, 11, 28, 14, 5, 9, 7).getTime();
  expect(["none", "seconds", "milliseconds", "local", "utc"].map((format) => lineTime(time, format))).toEqual(["", "14:05:09", "14:05:09.007", "2026-12-28 14:05:09.007", new Date(time).toISOString()]);
  const type = blockTypeOf("flow.log@1")!;
  expect(completeSettings(type, {})).toEqual({ time: "seconds", lines: 1000 });
  expect([9, 10, 5000, 5001, 10.5].map((lines) => problemWithSettings(type, { lines }) === undefined)).toEqual([false, true, true, false, false]);
});
