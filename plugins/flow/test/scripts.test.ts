import { afterEach, beforeEach, expect, test } from "bun:test";
import { blockTypeOf } from "../src/types/block-types.ts";
import { holdTimers } from "@f1/test-hub";
import { block, linked, problemOf, sayBusy, startFlows, stopHanging, theLamp, theSwitch, threadTimes, whenBusy, type RunningFlows } from "./running-flows.ts";

// What a script can do, and what happens when it goes wrong or never ends.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());

const ports = {
  inputs: [{ name: "level", valueType: "number@1" }, { name: "word", valueType: "string@1" }],
  calls: [{ name: "press", valueType: "none" }, { name: "choose", valueType: "string@1" }],
  outputs: [{ name: "double", valueType: "number@1" }, { name: "text", valueType: "string@1" }],
  events: [{ name: "done", valueType: "none" }, { name: "said", valueType: "string@1" }],
};
const script = (id: string, code: string) => block(id, "script", { ...ports, code });
/** One whose whole code is in `setup`, on its first line. */
const inSetup = (id: string, code: string) => script(id, `async function setup() { ${code}\n}`);
const errorsOf = async (id: string) => (await flows.read(`${id}:outputs.error.value`)) as string[];
async function untilError(id: string): Promise<string> {
  while ((await errorsOf(id)).length === 0) await Bun.sleep(1);
  return (await errorsOf(id))[0]!;
}

test("a script reads its inputs, sets its outputs and sends events", async () => {
  const code = `
let presses: number = 0;

function setup() {
  inputs.level.onChange((value) => {
    outputs.double.value = value * 2;
  });
  calls.press.onCall(() => {
    presses++;
    outputs.done.emit();
  });
  calls.choose.onCall(async (value) => {
    await Promise.resolve();
    outputs.said.emit(value + "!");
    outputs.text.value = value + " " + inputs.level.value + " " + presses + " " + outputs.double.value;
  });
}`;
  const nodes = [theSwitch, script("n1", code), theLamp];
  const flow = await flows.runFlow(nodes, linked("source.level > n1.level", "source.pressed > n1.press()", "source.chosen > n1.choose()", "n1.done > lamp.blink()", "n1.double > lamp.level"));
  flows.home.switch.patch({ outputs: { level: { value: 21 } } });
  await flows.untilIs(`${flow}/n1:outputs.double.value`, 42);
  flows.home.switch.emit("pressed");
  await flows.settled();
  flows.home.switch.emit("chosen", "hello");
  await flows.untilIs(`${flow}/n1:outputs.text.value`, "hello 21 1 42");
  expect(flows.asked).toEqual([{ level: 42 }, "blink"]);
});

test("an output that is a record has only what it was set to last", async () => {
  const settings = { calls: [{ name: "next", valueType: "none" }], outputs: [{ name: "found", valueType: "json@1" }], code: `function setup() { outputs.found.value = { first: 1, both: 1 }; calls.next.onCall(() => { outputs.found.value = { both: 2 }; }); }` };
  const flow = await flows.runFlow([block("n1", "script", settings)]);
  await flows.untilIs(`${flow}/n1:outputs.found.value`, { first: 1, both: 1 });
  await flows.browser.call(`${flow}/n1:calls.next`);
  await flows.settled();
  expect(await flows.read(`${flow}/n1:outputs.found.value`)).toEqual({ both: 2 });
});

test("onSet runs each time an input is set, and onChange only when it is another value", async () => {
  const code = `let set = 0, changed = 0;
const show = () => (outputs.text.value = set + " " + changed);
function setup() {
  inputs.word.onSet(() => { set++; show(); });
  inputs.word.onChange(() => { changed++; show(); });
}`;
  const flow = await flows.runFlow([theSwitch, script("n1", code)], linked("source.chosen > n1.word"));
  for (const [place, word] of ["a", "a", "b"].entries()) {
    flows.home.switch.emit("chosen", word);
    await flows.untilIs(`${flow}/n1:outputs.text.value`, ["1 1", "2 1", "3 2"][place]);
  }
});

test("what arrives while setup is still busy waits until it is ready", async () => {
  const flow = await flows.runFlow([inSetup("n1", `await new Promise((resolve) => setTimeout(resolve, 30));\ncalls.choose.onCall((value) => { outputs.text.value = value; });`)]);
  await flows.browser.call(`${flow}/n1:calls.choose`, { value: "early" });
  await flows.untilIs(`${flow}/n1:outputs.text.value`, "early");
});

test("cleanup runs when the flow is deployed again, disabled and removed, and what it sets still arrives", async () => {
  const code = (word: string) => `function setup() { outputs.text.value = "${word}"; }
async function cleanup() {
  await Promise.resolve();
  outputs.double.value = (outputs.double.value ?? 0) + 1;
  outputs.done.emit();
}`;
  const links = linked("n1.double > lamp.level", "n1.done > lamp.blink()");
  const flow = await flows.runFlow([script("n1", code("first")), theLamp], links);
  await flows.redraw(flow, [script("n1", code("second")), theLamp], links);
  await flows.untilIs(`${flow}/n1:outputs.text.value`, "second");
  await flows.settled();
  expect(flows.asked).toEqual([{ level: 1 }, "blink"]);
  await flows.browser.call(`${flow}:calls.setDisabled`, { value: true });
  expect(await flows.read(`${flow}/n1:outputs.double.value`)).toBe(2);
  await flows.browser.call(`${flow}:calls.setDisabled`, { value: false });
  await flows.settled();
  await flows.browser.call(`${flow}:calls.remove`);
  await flows.browser.get("home/lamp");
  expect(flows.asked.filter((each) => each !== "blink")).toEqual([{ level: 1 }, { level: 2 }, { level: 3 }]);
});

test("a cleanup that never finishes does not keep the flow from being deployed", async () => {
  const cleanups = holdTimers(threadTimes.cleanup);
  const flow = await flows.runFlow([script("n1", `function setup() {}\nfunction cleanup() { while (true); }`), script("n2", `function setup() {}\nconst cleanup = () => new Promise(() => {});`)]);
  let isDeployed = false;
  const deploying = flows.redraw(flow, [inSetup("n1", `outputs.text.value = "new";`)]).then(() => void (isDeployed = true));
  while (!isDeployed) {
    if (cleanups.waiting > 0) cleanups.pass();
    await Bun.sleep(1);
  }
  await deploying;
  cleanups.release();
  await flows.untilIs(`${flow}/n1:outputs.text.value`, "new");
  expect(await flows.read(`${flow}:outputs.running.value`)).toBe(true);
});

test("a mistake is an error of the script, with the line, until it succeeds again, and the rest runs", async () => {
  const code = `// A comment\nfunction setup() {\n  calls.choose.onCall((value) => {\n    if (value === "bad") throw new Error("Not that");\n    outputs.text.value = value;\n  });\n}`;
  const flow = await flows.runFlow([theSwitch, script("n1", code), script("n2", "let a = 1;\n\nlet b = = 2;"), script("n3", "\nnothing.at.all;"), block("n4", "toggle"), theLamp], linked("source.pressed > n4.toggle()", "n4.on > lamp.on"));
  expect(await untilError(`${flow}/n2`)).toStartWith("Line 3: ");
  expect(await untilError(`${flow}/n3`)).toMatch(/^Line 2: .*nothing/);
  expect(await problemOf(flows.browser.call(`${flow}/n1:calls.choose`, { value: "bad" }))).toContain("Not that");
  expect(await untilError(`${flow}/n1`)).toBe("Line 4: Not that");
  await flows.browser.call(`${flow}/n1:calls.choose`, { value: "good" });
  await flows.untilIs(`${flow}/n1:outputs.error.value`, []);
  flows.home.switch.emit("pressed");
  await flows.untilIs("home/lamp:outputs.on.value", true);
});

test("an error in a timer is an error of the script too", async () => {
  const flow = await flows.runFlow([inSetup("n1", `setTimeout(() => {\n  throw new Error("Late");\n}, 1);`), inSetup("n2", `let count = 0; const timer = setInterval(() => { outputs.double.value = ++count; if (count === 3) clearInterval(timer); }, 1);`)]);
  expect(await untilError(`${flow}/n1`)).toBe("Line 2: Late");
  await flows.untilIs(`${flow}/n2:outputs.double.value`, 3);
  expect(await flows.read(`${flow}:outputs.running.value`)).toBe(true);
});

test("what cannot be done with a port says what to write instead", async () => {
  const tried = {
    n1: [`outputs.double.value = "two";`, `"double": "two" is not a number`],
    n2: [`outputs.duoble.value = 2;`, `There is no output "duoble"`],
    n3: [`inputs.levle.value;`, `There is no input "levle"`],
    n4: [`calls.pres.onCall(() => {});`, `There is no call "pres"`],
    n5: [`outputs.said.emit(5);`, `"said": 5 is not a text`],
    n6: [`outputs.done.emit(5);`, `carries nothing`],
    n7: [`inputs.level.value = 5;`, `The input "level" cannot be set by the script`],
    n8: [`outputs.double = 5;`, `outputs.double.value = …`],
    n9: [`outputs.said.value = "x";`, `outputs.said.emit(…)`],
    n10: [`outputs.double.emit(5);`, `outputs.double.value = …`],
    n11: [`inputs.level.onChange("x");`, `needs a function`],
    // How it was written before.
    n12: [`on("level", () => {});`, `inputs.name.onChange(…)`],
    n13: [`emit("done");`, `outputs.name.emit(…)`],
  } as const;
  const flow = await flows.runFlow([...Object.entries(tried).map(([id, [code]]) => inSetup(id, code)), script("n14", `outputs.double.value = 1;`), script("n15", "  ")]);
  for (const [id, [, text]] of Object.entries(tried)) expect(await untilError(`${flow}/${id}`)).toContain(text);
  expect(await untilError(`${flow}/n14`)).toBe("There must be a function setup(), which runs when the flow starts");
  expect(await errorsOf(`${flow}/n15`)).toEqual([]);
});

test("somebody who follows the log also gets what is written while the flow starts again", async () => {
  const flow = await flows.runFlow([inSetup("n1", `log("Began");`)]);
  const lines: unknown[] = [];
  const log = flows.browser.subscribe(`${flow}/n1:outputs.log`);
  log.onEvent(({ data }) => lines.push(data));
  await log.ready;
  for (let times = 0; times < 2; times++) {
    await flows.browser.call(`${flow}:calls.restart`);
    await flows.settled();
  }
  expect(lines).toEqual(["Began", "Began"]);
});

test("the log is sent to those who follow it", async () => {
  const flow = await flows.runFlow([inSetup("n1", `calls.choose.onCall((value) => { log("chosen", { value }); console.log(value); });`)]);
  const lines: unknown[] = [];
  const log = flows.browser.subscribe(`${flow}/n1:outputs.log`);
  log.onEvent(({ data }) => lines.push(data));
  await flows.settled();
  await flows.browser.call(`${flow}/n1:calls.choose`, { value: "red" });
  await flows.settled();
  expect(lines).toEqual(['chosen {\n  value: "red",\n}', "red"]);
});

test("a new script begins with a template that works", async () => {
  const { startsWith } = blockTypeOf("flow.script@1")!;
  const flow = await flows.runFlow([theSwitch, block("n1", "script", startsWith)], linked("source.level > n1.input1"));
  const lines: unknown[] = [];
  flows.browser.subscribe(`${flow}/n1:outputs.log`).onEvent(({ data }) => lines.push(data));
  await flows.settled();
  flows.home.switch.patch({ outputs: { level: { value: 21 } } });
  await flows.untilIs(`${flow}/n1:outputs.output1.value`, 21);
  await flows.settled();
  expect(lines).toEqual(["input1 is now 21", "Changes so far: 1"]);
  expect(await errorsOf(`${flow}/n1`)).toEqual([]);
});

// The two scripts that the owner wanted to be able to write.

test("a light with a timer turns off by itself after the time that comes from an input", async () => {
  const code = `let timer;

function turnOff() {
  clearTimeout(timer);
  outputs.light.value = false;
}

function setup() {
  // Such as from a motion sensor. The time begins when nobody moves any longer.
  inputs.motion.onChange((isMoving) => {
    clearTimeout(timer);
    if (isMoving) outputs.light.value = true;
    else timer = setTimeout(turnOff, (inputs.seconds.value ?? 60) * 1000);
  });
  // Such as from a button on the wall.
  calls.toggle.onCall(() => {
    if (outputs.light.value) return turnOff();
    outputs.light.value = true;
    timer = setTimeout(turnOff, (inputs.seconds.value ?? 60) * 1000);
  });
}

function cleanup() {
  turnOff();
}`;
  const settings = { inputs: [{ name: "motion", valueType: "boolean@1" }, { name: "seconds", valueType: "number@1" }], calls: [{ name: "toggle", valueType: "none" }], outputs: [{ name: "light", valueType: "boolean@1" }], code };
  flows.home.switch.patch({ outputs: { level: { value: 0.05 } } });
  const flow = await flows.runFlow([theSwitch, block("n1", "script", settings), theLamp], linked("source.on > n1.motion", "source.level > n1.seconds", "source.pressed > n1.toggle()", "n1.light > lamp.on"));
  for (const start of [() => flows.home.switch.patch({ outputs: { on: { value: true } } }), () => flows.home.switch.emit("pressed")]) {
    start();
    await flows.untilIs("home/lamp:outputs.on.value", true);
    flows.home.switch.patch({ outputs: { on: { value: false } } });
    await flows.untilIs("home/lamp:outputs.on.value", false);
  }
  flows.home.switch.patch({ outputs: { on: { value: true } } });
  await flows.untilIs("home/lamp:outputs.on.value", true);
  await flows.browser.call(`${flow}:calls.setDisabled`, { value: true });
  await flows.untilIs("home/lamp:outputs.on.value", false);
});

test("the example with adjacent rooms: motion lights a room up, and dims up the lights in those beside it", async () => {
  const file = await Bun.file(`${import.meta.dir}/../examples/adjacent-rooms.f1.json`).json();
  const { flows: made } = (await flows.browser.call("flow/engine:calls.importFile", { file })) as { flows: string[] };
  const flow = made[0]!;
  // It is only a draft, so that nothing runs before the user has looked at it.
  expect(await flows.read(`${flow}:outputs.deployed.value`)).toBeUndefined();
  await flows.browser.call(`${flow}:calls.deploy`);
  // One type is used three times, and the hallway has another value for when somebody is beside it.
  const deployed = (await flows.read(`${flow}:outputs.deployed.value`)) as { nodes: { type: string }[] };
  const types = deployed.nodes.map(({ type }) => type).filter((type) => type !== "flow.toggle@1");
  expect(types).toEqual(Array(3).fill("flow.script.room-with-neighbours@1"));
  const untilBrightness = async (...wanted: number[]) => {
    for (const [place, name] of ["kitchen", "hallway", "office"].entries()) await flows.untilIs(`${flow}/${name}:outputs.brightness.value`, wanted[place]);
  };
  await untilBrightness(0, 0, 0);
  await flows.browser.call(`${flow}/kitchenMotion:calls.turnOn`);
  await untilBrightness(100, 30, 0);
  await flows.browser.call(`${flow}/hallwayMotion:calls.turnOn`);
  await untilBrightness(100, 100, 15);
  await flows.browser.call(`${flow}/kitchenMotion:calls.turnOff`);
  await untilBrightness(15, 100, 15);
  await flows.browser.call(`${flow}/hallwayMotion:calls.turnOff`);
  await untilBrightness(0, 0, 0);
});

test("a script with an endless loop stops its own flow, which says so, and no other", async () => {
  const checks = holdTimers(threadTimes.checkEvery);
  const other = await flows.runFlow([theSwitch, block("n1", "toggle"), theLamp], linked("source.pressed > n1.toggle()", "n1.on > lamp.on"), "Other");
  const nodes = [block("n1", "toggle"), { ...script("n2", `function setup() { calls.press.onCall(() => { ${sayBusy} while (true); }); }`), name: "Busy" }];
  const flow = await flows.runFlow(nodes, linked("n1.on > n2.level").slice(1), "Hanging");
  const busy = whenBusy();
  const pressing = problemOf(flows.browser.call(`${flow}/n2:calls.press`));
  await busy;
  flows.home.switch.emit("pressed");
  await flows.untilIs("home/lamp:outputs.on.value", true);
  await stopHanging(flows, flow, checks, [other]);
  checks.release();
  expect(await pressing).toContain("has been stopped");
  expect((await errorsOf(flow))[0]).toContain("“Busy” was busy");
  expect((await errorsOf(`${flow}/n2`))[0]).toContain("did not finish");
  expect(await problemOf(flows.browser.call(`${flow}/n1:calls.toggle`))).toContain('has no call "toggle" right now');
  expect(await flows.read(`${other}:outputs.running.value`)).toBe(true);
  // It can be started again, and is then as it was.
  await flows.browser.call(`${flow}:calls.restart`);
  await flows.browser.call(`${flow}/n1:calls.toggle`);
  await flows.untilIs(`${flow}/n1:outputs.on.value`, true);
  expect(await errorsOf(flow)).toEqual([]);
  expect(await errorsOf(`${flow}/n2`)).toEqual([]);
});

test("a script that ends its thread stops its flow too, and one that waits for long does not", async () => {
  const flow = await flows.runFlow([script("n1", `function setup() { calls.press.onCall(() => process.exit(0)); }`), script("n2", `async function setup() { await new Promise((resolve) => setTimeout(resolve, 1000)); outputs.text.value = "awake"; }`)]);
  await flows.untilIs(`${flow}/n2:outputs.text.value`, "awake");
  expect(await flows.read(`${flow}:outputs.running.value`)).toBe(true);
  expect(await problemOf(flows.browser.call(`${flow}/n1:calls.press`))).toContain("has been stopped");
  await flows.untilIs(`${flow}:outputs.running.value`, false);
  expect((await errorsOf(flow))[0]).toContain("ended the flow");
});
