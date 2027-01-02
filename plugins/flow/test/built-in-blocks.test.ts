import { afterEach, beforeEach, expect, test } from "bun:test";
import { isScheduled } from "../src/plugin-server/schedule.ts";
import { completeSettings, blockTypeOf, blockTypes, problemWithSettings } from "../src/types/block-types.ts";
import { linked, block, startFlows, theLamp, theSwitch, type RunningFlows } from "./running-flows.ts";

// What each of the nodes does that come with F1.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());

const turn = (outputs: { on?: boolean; level?: number }) =>
  flows.home.switch.patch({ outputs: Object.fromEntries(Object.entries(outputs).map(([name, value]) => [name, { value }])) });
/** The events that an output has sent since now. */
function eventsOf(address: string): unknown[] {
  const events: unknown[] = [];
  flows.browser.subscribe(address).onEvent(({ data }) => events.push(data ?? true));
  return events;
}

test("a toggle switches each time, and follows how the lamp really is", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "toggle"), theLamp], linked("source.pressed > n1.toggle()", "n1.on > lamp.on", "lamp.on > n1.on"));
  await flows.untilIs(`${flow}/n1:outputs.on.value`, false);
  flows.home.switch.emit("pressed");
  await flows.untilIs("home/lamp:outputs.on.value", true);
  await flows.browser.patch("home/lamp", { inputs: { on: { value: false } } });
  await flows.untilIs(`${flow}/n1:outputs.on.value`, false);
  flows.home.switch.emit("pressed");
  await flows.untilIs("home/lamp:outputs.on.value", true);
  await flows.browser.call(`${flow}/n1:calls.turnOff`);
  await flows.untilIs("home/lamp:outputs.on.value", false);
  await flows.browser.call(`${flow}/n1:calls.turnOn`);
  await flows.untilIs("home/lamp:outputs.on.value", true);
});

test("set value sends its value each time, and a text also fits a choice that has it", async () => {
  const nodes = [theSwitch, block("n1", "set-value", { value: 40 }), block("n2", "set-value", { valueType: "string@1", value: "party" }), block("n3", "set-value", { valueType: "string@1", value: "sleep" }), theLamp];
  const flow = await flows.runFlow(nodes, linked("source.pressed > n1.send()", "n1.sent > lamp.level", "source.pressed > n2.send()", "n2.sent > lamp.effect", "n3.sent > lamp.effect"));
  flows.home.switch.emit("pressed");
  flows.home.switch.emit("pressed");
  await flows.settled();
  expect(flows.asked).toEqual([{ level: 40 }, { effect: "party" }, { level: 40 }, { effect: "party" }]);
  expect((await flows.read(`${flow}/l5:outputs.error.value`)) as string[]).toEqual(['The choice "sleep" does not exist there']);
});

test("compare finds out whether a value is as wanted, and tells when that changes", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "compare", { how: "above", with: 25 })], linked("source.level > n1.value"));
  const [becameTrue, becameFalse] = [eventsOf(`${flow}/n1:outputs.becameTrue`), eventsOf(`${flow}/n1:outputs.becameFalse`)];
  await flows.settled();
  expect(await flows.read(`${flow}/n1:outputs.result.value`)).toBeUndefined();
  for (const level of [26, 25, 27, 28]) {
    turn({ level });
    await flows.untilIs(`${flow}/n1:outputs.result.value`, level > 25);
    await flows.settled();
  }
  // The first result is not a change.
  expect([becameTrue, becameFalse]).toEqual([[true], [false]]);
});

test("the events of a compare node turn a lamp on and off, whether they set its input or make its calls", async () => {
  const nodes = [theSwitch, block("n1", "compare", { how: "above", with: 25 }), block("n2", "compare", { valueType: "string@1", how: "equal", with: "on" }), theLamp];
  const flow = await flows.runFlow(nodes, linked("source.level > n1.value", "source.chosen > n2.check()", "n1.becameTrue > lamp.on", "n1.becameFalse > lamp.on", "n1.becameTrue > lamp.blink()", "n2.matched > lamp.on", "n2.notMatched > lamp.on"));
  turn({ level: 20 });
  await flows.untilIs(`${flow}/n1:outputs.result.value`, false);
  turn({ level: 30 });
  await flows.untilIs("home/lamp:outputs.on.value", true);
  turn({ level: 20 });
  await flows.untilIs("home/lamp:outputs.on.value", false);
  flows.home.switch.emit("chosen", "on");
  await flows.untilIs("home/lamp:outputs.on.value", true);
  flows.home.switch.emit("chosen", "off");
  await flows.untilIs("home/lamp:outputs.on.value", false);
  expect(flows.asked.filter((each) => each === "blink")).toHaveLength(1);
});

test("the events of a schedule carry whether it is on", () => {
  const { started, ended } = blockTypeOf("flow.schedule@1")!.ports({}).outputs!;
  expect([started!.valueType, ended!.valueType]).toEqual(["boolean@1", "boolean@1"]);
});

test("compare checks what comes with an event, also when it is the same twice", async () => {
  await flows.runFlow([theSwitch, block("n1", "compare", { valueType: "string@1", how: "equal", with: "twice" }), theLamp], linked("source.chosen > n1.check()", "n1.matched > lamp.blink()"));
  for (const chosen of ["twice", "once", "twice"]) flows.home.switch.emit("chosen", chosen);
  await flows.settled();
  expect(flows.asked).toEqual(["blink", "blink"]);
});

test("and and or look at all of their inputs, and their results can be the opposite", async () => {
  const names = ["and", "or", "notAnd", "notOr"];
  const nodes = [theSwitch, block("n0", "toggle"), block("and", "and"), block("or", "or"), block("notAnd", "and", { isOpposite: true }), block("notOr", "or", { isOpposite: true })];
  const flow = await flows.runFlow(nodes, linked(...names.flatMap((each) => [`source.on > ${each}.a`, `n0.on > ${each}.b`])));
  const results = async () => Promise.all(names.map((each) => flows.read(`${flow}/${each}:outputs.result.value`)));
  await flows.settled();
  expect(await results()).toEqual([false, false, true, true]);
  turn({ on: true });
  await flows.untilIs(`${flow}/or:outputs.result.value`, true);
  await flows.settled();
  expect(await results()).toEqual([false, true, true, false]);
  await flows.browser.call(`${flow}/n0:calls.turnOn`);
  await flows.untilIs(`${flow}/and:outputs.result.value`, true);
  await flows.settled();
  expect(await results()).toEqual([true, true, false, false]);
});

test("and and or have only the inputs that are used, and one without a link makes no difference", async () => {
  const nodes = [theSwitch, block("few", "and"), { ...block("withDefault", "and"), values: { b: false } }, block("none", "and"), block("many", "and", { count: 2 })];
  const flow = await flows.runFlow(nodes, linked("source.on > few.a", "source.on > few.c", "source.on > withDefault.a", ...["a", "b", "c", "d"].map((input) => `source.on > many.${input}`)));
  turn({ on: true });
  await flows.untilIs(`${flow}/few:outputs.result.value`, true);
  await flows.untilIs(`${flow}/many:outputs.result.value`, true);
  await flows.settled();
  expect(await Promise.all(["withDefault", "none"].map((each) => flows.read(`${flow}/${each}:outputs.result.value`)))).toEqual([false, false]);
  expect(Object.keys((await flows.object(`${flow}/few`)).inputs ?? {})).toEqual(["a", "c"]);
});

test("a delay goes off a while after its input, and not when that comes back in time", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "delay", { offAfter: 300 })], linked("source.on > n1.on"));
  const isOn = () => flows.read(`${flow}/n1:outputs.on.value`);
  turn({ on: true });
  await flows.untilIs(`${flow}/n1:outputs.on.value`, true);
  turn({ on: false });
  await flows.settled();
  turn({ on: true });
  await Bun.sleep(350);
  expect(await isOn()).toBe(true);
  // How long it takes is measured, since a busy computer can be too slow to look in between.
  const turnedOff = performance.now();
  turn({ on: false });
  await flows.untilIs(`${flow}/n1:outputs.on.value`, false);
  expect(performance.now() - turnedOff).toBeGreaterThan(290);
  await flows.browser.call(`${flow}/n1:calls.pulse`);
  await flows.untilIs(`${flow}/n1:outputs.on.value`, true);
  await flows.untilIs(`${flow}/n1:outputs.on.value`, false);
});

test("a delay that was waiting begins again when the engine is started again", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "delay", { offAfter: 2000 })], linked("source.on > n1.on"));
  turn({ on: true });
  await flows.untilIs(`${flow}/n1:outputs.on.value`, true);
  turn({ on: false });
  await flows.settled();
  // Long enough that it still waits when the engine stops, also on a busy computer.
  const restarted = performance.now();
  await flows.restartEngine();
  await flows.untilIs(`${flow}/n1:outputs.on.value`, false);
  expect(performance.now() - restarted).toBeGreaterThan(1990);
});

test("a schedule is on between its two times, on its days, also past midnight", () => {
  const all = completeSettings(blockTypeOf("flow.schedule@1")!, {});
  // 25 December 2026 is a Friday.
  const at = (day: number, time: string) => new Date(`2026-12-${day}T${time}`);
  expect([isScheduled(all, at(25, "07:59")), isScheduled(all, at(25, "08:00")), isScheduled(all, at(25, "21:59")), isScheduled(all, at(25, "22:00"))]).toEqual([false, true, true, false]);
  const night = { from: "22:00", to: "06:30", days: ["friday"] };
  expect([isScheduled(night, at(25, "21:59")), isScheduled(night, at(25, "23:00")), isScheduled(night, at(26, "06:29")), isScheduled(night, at(26, "06:30"))]).toEqual([false, true, true, false]);
  expect([isScheduled(night, at(25, "05:00")), isScheduled(night, at(26, "23:00"))]).toEqual([false, false]);
  expect(isScheduled({ from: "00:00", to: "00:00", days: ["friday"] }, at(25, "12:00"))).toBe(true);
});

test("a schedule is on as soon as it is deployed", async () => {
  const flow = await flows.runFlow([block("n1", "schedule", { from: "00:00", to: "00:00" }), block("n2", "schedule", { days: [] })]);
  await flows.untilIs(`${flow}/n1:outputs.on.value`, true);
  await flows.untilIs(`${flow}/n2:outputs.on.value`, false);
});

test("a button is pressed for as long as it is held, and a call presses it for a moment", async () => {
  const flow = await flows.runFlow([block("n1", "button@2"), theLamp], linked("n1.pressed > lamp.on"));
  await flows.untilIs(`${flow}/n1:outputs.pressed.value`, false);
  await flows.settled();
  flows.asked.length = 0;
  let clicks = 0;
  const events = flows.browser.subscribe(`${flow}/n1:outputs.clicked`);
  events.onEvent(() => clicks++);
  await events.ready;
  const hold = (value: boolean) => flows.browser.patch(`${flow}/n1`, { inputs: { pressed: { value } } });
  await hold(true);
  await flows.settled();
  expect([flows.asked, clicks]).toEqual([[{ on: true }], 1]);
  await hold(false);
  await flows.settled();
  expect([flows.asked, clicks]).toEqual([[{ on: true }, { on: false }], 1]);
  await flows.browser.call(`${flow}/n1:calls.press`);
  await flows.untilIs(`${flow}/n1:outputs.pressed.value`, false);
  await flows.settled();
  expect([flows.asked.slice(2), clicks]).toEqual([[{ on: true }, { on: false }], 2]);
});

test("a button that was held when the flow stopped is not pressed when it starts again", async () => {
  const flow = await flows.runFlow([block("n1", "button@2")]);
  await flows.browser.patch(`${flow}/n1`, { inputs: { pressed: { value: true } } });
  await flows.untilIs(`${flow}/n1:outputs.pressed.value`, true);
  await flows.restartEngine();
  await flows.untilIs(`${flow}/n1:outputs.pressed.value`, false);
});

test("a button sends an event that turns something on each time it is pressed", async () => {
  const flow = await flows.runFlow([block("n1", "button@2"), block("n2", "toggle"), theLamp], linked("n1.clicked > n2.toggle()", "n1.clicked > lamp.on"));
  await flows.browser.call(`${flow}/n1:calls.press`);
  await flows.untilIs(`${flow}/n2:outputs.on.value`, true);
  await flows.browser.call(`${flow}/n1:calls.press`);
  await flows.untilIs(`${flow}/n2:outputs.on.value`, false);
  await flows.settled();
  expect(flows.asked).toEqual([{ on: true }, { on: true }]);
});

test("a slider begins at its lowest value, sends what it is moved to, and keeps it when the flow starts again", async () => {
  const nodes = [block("n1", "slider", { min: 10, max: 50 }), theLamp];
  const flow = await flows.runFlow(nodes, linked("n1.value > lamp.level"));
  await flows.untilIs(`${flow}/n1:outputs.value.value`, 10);
  await flows.browser.patch(`${flow}/n1`, { inputs: { value: { value: 35 } } });
  await flows.untilIs(`${flow}/n1:outputs.value.value`, 35);
  await flows.browser.call(`${flow}:calls.restart`);
  await flows.settled();
  expect(await flows.read(`${flow}/n1:outputs.value.value`)).toBe(35);
  expect(problemWithSettings(blockTypeOf("flow.slider@1")!, { min: 5, max: 5 })).toStartWith("Highest value");
});

test("the time that a graph shows can be changed without starting the flow again", async () => {
  const [counter, graph] = [block("n1", "script", { outputs: [{ name: "starts", valueType: "number@1" }], code: "function setup() { outputs.starts.value = Date.now() }" }), block("n2", "graph")];
  const flow = await flows.runFlow([counter, graph]);
  const startedAt = await flows.read(`${flow}/n1:outputs.starts.value`);
  await flows.redraw(flow, [counter, { ...graph, settings: { seconds: "86400" } }]);
  expect(await flows.read(`${flow}/n1:outputs.starts.value`)).toBe(startedAt);
  expect(JSON.stringify(await flows.read(`${flow}:outputs.deployed.value`))).toContain("86400");
  await flows.redraw(flow, [counter, { ...graph, settings: { count: 2 } }]);
  expect(await flows.read(`${flow}/n1:outputs.starts.value`)).not.toBe(startedAt);
});

test("every node can be made without any settings, and one that does not fit any more gets the first value", () => {
  for (const type of blockTypes) expect(problemWithSettings(type, {})).toBeUndefined();
  const compare = blockTypeOf("flow.compare@1")!;
  expect(completeSettings(compare, { valueType: "string@1", how: "above", with: 25 })).toEqual({ valueType: "string@1", how: "equal", with: "" });
  expect(problemWithSettings(compare, { valueType: "string@1", with: 25 })).toStartWith("This:");
});
