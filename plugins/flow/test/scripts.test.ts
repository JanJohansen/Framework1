import { afterEach, beforeEach, expect, test } from "bun:test";
import { linked, own, problemOf, startFlows, theLamp, theSwitch, type RunningFlows } from "./running-flows.ts";

// What a script can do, and what happens when it goes wrong or never ends.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows({ times: { checkEvery: 160, missedChecks: 5 } });
});
afterEach(() => flows.stop());

const ports = {
  inputs: [{ name: "level", valueType: "number@1" }],
  calls: [{ name: "press", valueType: "none" }, { name: "choose", valueType: "string@1" }],
  outputs: [{ name: "double", valueType: "number@1" }, { name: "text", valueType: "string@1" }],
  events: [{ name: "done", valueType: "none" }, { name: "said", valueType: "string@1" }],
};
const script = (id: string, code: string) => own(id, "script", { ...ports, code });
const errorsOf = async (id: string) => (await flows.read(`${id}:outputs.error.value`)) as string[];
async function untilError(id: string): Promise<string> {
  while ((await errorsOf(id)).length === 0) await Bun.sleep(1);
  return (await errorsOf(id))[0]!;
}

test("a script reads its inputs, sets its outputs and sends events", async () => {
  const code = `
let presses: number = 0;
on("level", (value) => { outputs.double = value * 2; });
on("press", () => { presses++; emit("done"); });
on("choose", async (value) => {
  await Promise.resolve();
  emit("said", value + "!");
  outputs.text = value + " " + inputs.level + " " + presses;
});`;
  const nodes = [theSwitch, script("n1", code), theLamp];
  const flow = await flows.runFlow(nodes, linked("source.level > n1.level", "source.pressed > n1.press()", "source.chosen > n1.choose()", "n1.done > lamp.blink()", "n1.double > lamp.level"));
  flows.home.switch.patch({ outputs: { level: { value: 21 } } });
  await flows.untilIs(`${flow}/n1:outputs.double.value`, 42);
  flows.home.switch.emit("pressed");
  await flows.settled();
  flows.home.switch.emit("chosen", "hello");
  await flows.untilIs(`${flow}/n1:outputs.text.value`, "hello 21 1");
  expect(flows.asked).toEqual([{ level: 42 }, "blink"]);
});

test("what arrives while the code runs for the first time waits until it is ready", async () => {
  const code = `await new Promise((resolve) => setTimeout(resolve, 30));\non("choose", (value) => { outputs.text = value; });`;
  const flow = await flows.runFlow([script("n1", code)]);
  await flows.browser.call(`${flow}/n1:calls.choose`, { value: "early" });
  await flows.untilIs(`${flow}/n1:outputs.text.value`, "early");
});

test("a mistake is an error of the script, with the line, until it succeeds again, and the rest runs", async () => {
  const code = `// A comment\n\non("choose", (value) => {\n  if (value === "bad") throw new Error("Not that");\n  outputs.text = value;\n});`;
  const flow = await flows.runFlow([theSwitch, script("n1", code), script("n2", "let a = 1;\n\nlet b = = 2;"), script("n3", "nothing.at.all;"), own("n4", "toggle"), theLamp], linked("source.pressed > n4.toggle()", "n4.on > lamp.on"));
  expect(await untilError(`${flow}/n2`)).toStartWith("Line 3: ");
  expect(await untilError(`${flow}/n3`)).toMatch(/^Line 1: .*nothing/);
  expect(await problemOf(flows.browser.call(`${flow}/n1:calls.choose`, { value: "bad" }))).toContain("Not that");
  expect(await untilError(`${flow}/n1`)).toBe("Line 4: Not that");
  await flows.browser.call(`${flow}/n1:calls.choose`, { value: "good" });
  await flows.untilIs(`${flow}/n1:outputs.error.value`, []);
  flows.home.switch.emit("pressed");
  await flows.untilIs("home/lamp:outputs.on.value", true);
});

test("an error in a timer is an error of the script too", async () => {
  const flow = await flows.runFlow([script("n1", `setTimeout(() => {\n  throw new Error("Late");\n}, 1);`), script("n2", `let count = 0; const timer = setInterval(() => { outputs.double = ++count; if (count === 3) clearInterval(timer); }, 1);`)]);
  expect(await untilError(`${flow}/n1`)).toBe("Line 2: Late");
  await flows.untilIs(`${flow}/n2:outputs.double.value`, 3);
  expect(await flows.read(`${flow}:outputs.running.value`)).toBe(true);
});

test("what does not fit a port, or a port that is not there, is refused with its name", async () => {
  const tried = {
    n1: [`outputs.double = "two";`, `"double": "two" is not a number`],
    n2: [`outputs.duoble = 2;`, `There is no output "duoble"`],
    n3: [`inputs.levle;`, `There is no input "levle"`],
    n4: [`on("pres", () => {});`, `There is no input and no call "pres"`],
    n5: [`emit("said", 5);`, `"said": 5 is not a text`],
    n6: [`emit("done", 5);`, `carries nothing`],
    n7: [`inputs.level = 5;`, `cannot be set by the script`],
  } as const;
  const flow = await flows.runFlow(Object.entries(tried).map(([id, [code]]) => script(id, code)));
  for (const [id, [, text]] of Object.entries(tried)) expect(await untilError(`${flow}/${id}`)).toContain(text);
});

test("the log is sent to those who follow it", async () => {
  const flow = await flows.runFlow([script("n1", `on("choose", (value) => { log("chosen", { value }); console.log(value); });`)]);
  const lines: unknown[] = [];
  const log = flows.browser.subscribe(`${flow}/n1:outputs.log`);
  log.onEvent(({ data }) => lines.push(data));
  await flows.settled();
  await flows.browser.call(`${flow}/n1:calls.choose`, { value: "red" });
  await flows.settled();
  expect(lines).toEqual(['chosen {\n  value: "red",\n}', "red"]);
});

test("a script with an endless loop stops its own flow, which says so, and no other", async () => {
  const other = await flows.runFlow([theSwitch, own("n1", "toggle"), theLamp], linked("source.pressed > n1.toggle()", "n1.on > lamp.on"), "Other");
  const nodes = [own("n1", "toggle"), { ...script("n2", `on("press", () => { while (true); });`), name: "Busy" }];
  const flow = await flows.runFlow(nodes, linked("n1.on > n2.level").slice(1), "Hanging");
  const pressing = problemOf(flows.browser.call(`${flow}/n2:calls.press`));
  flows.home.switch.emit("pressed");
  await flows.untilIs("home/lamp:outputs.on.value", true);
  expect(await pressing).toContain("has been stopped");
  await flows.untilIs(`${flow}:outputs.running.value`, false);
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
  const flow = await flows.runFlow([script("n1", `on("press", () => process.exit(0));`), script("n2", `await new Promise((resolve) => setTimeout(resolve, 1000)); outputs.text = "awake";`)]);
  await flows.untilIs(`${flow}/n2:outputs.text.value`, "awake");
  expect(await flows.read(`${flow}:outputs.running.value`)).toBe(true);
  expect(await problemOf(flows.browser.call(`${flow}/n1:calls.press`))).toContain("has been stopped");
  await flows.untilIs(`${flow}:outputs.running.value`, false);
  expect((await errorsOf(flow))[0]).toContain("ended the flow");
});
