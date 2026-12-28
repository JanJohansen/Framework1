import { afterEach, beforeEach, expect, test } from "bun:test";
import type { LiveObject } from "@f1/sdk";
import { holdTimers } from "@f1/test-hub";
import { block, linked, problemOf, sayBusy, startFlows, stopHanging, theSwitch, threadTimes, whenBusy, type RunningFlows } from "./running-flows.ts";

// What flows tell people, and what scripts find by themselves.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());

/** The notifications that are current, as their titles. */
async function titles(): Promise<string[]> {
  const ids = Object.keys(await flows.browser.get({ type: "notification@1" }));
  const objects = await Promise.all(ids.map((id) => flows.browser.get(id).catch(() => undefined) as Promise<LiveObject | undefined>));
  return objects.flatMap((object) => (object ? [object.outputs.title!.value as string] : [])).sort();
}
async function untilTitles(...wanted: string[]) {
  while (JSON.stringify(await titles()) !== JSON.stringify([...wanted].sort())) await Bun.sleep(5);
}
const close = async () => {
  for (const id of Object.keys(await flows.browser.get({ type: "notification@1" }))) await flows.browser.call("f1/notifications:calls.close", { id });
};
const turn = (value: boolean) => flows.home.switch.patch({ outputs: { on: { value } } });
const listed = (name: string) => ({ outputs: [{ name, valueType: "json@1" }], inputs: [{ name: "limit", valueType: "number@1" }] });
const script = (code: string) => block("code", "script", { ...listed("seen"), code });
/** An object with a battery, as another client has it. */
const announceSensor = (name: string, level: number) =>
  flows.home.client.announce(name, {
    type: ["home.sensor@1", "device@1"],
    name: `Sensor ${name}`,
    tags: { room: ["hall"] },
    definition: { outputs: { power: { portType: "state", name: "Battery", valueType: { type: "number@1", unit: "%" } }, moved: { portType: "event", valueType: "string@1" } } },
    outputs: { power: { value: level } },
  });

test("a block shows a notification while its input is true, and tells when somebody has closed it", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "send-notification", { title: "The gate is open", level: "warning" }), block("n2", "toggle")], linked("source.on > n1.active", "n1.closed > n2.toggle()"), "Gate");
  turn(true);
  await untilTitles("The gate is open");
  turn(false);
  await untilTitles();
  expect(await flows.read(`${flow}/n2:outputs.on.value`)).toBe(false);
  turn(true);
  await untilTitles("The gate is open");
  await close();
  await flows.untilIs(`${flow}/n2:outputs.on.value`, true);
  expect(await titles()).toEqual([]);
});

test("a block sends one each time it is asked to, with the text from the flow", async () => {
  await flows.runFlow([theSwitch, block("n1", "send-notification", { title: "Somebody rang", text: "At the door", level: "information" })], linked("source.pressed > n1.send()", "source.chosen > n1.text"));
  flows.home.switch.emit("pressed");
  await untilTitles("Somebody rang");
  flows.home.switch.emit("chosen", "At the gate");
  flows.home.switch.emit("pressed");
  await untilTitles("Somebody rang", "Somebody rang");
  const texts = await Promise.all(Object.keys(await flows.browser.get({ type: "notification@1" })).map((id) => flows.read(`${id}:outputs.text.value`)));
  expect(texts.sort()).toEqual(["At the door", "At the gate"]);
});

test("a flow that sends is a source with its name, until it does not send any more", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "send-notification")], linked("source.on > n1.active"), "Gate");
  const source = `${flow}/notification-source`;
  await flows.untilIs(`${source}:name`, "Gate");
  await flows.browser.call(`${flow}:calls.rename`, { name: "Front gate" });
  await flows.untilIs(`${source}:name`, "Front gate");
  turn(true);
  await untilTitles("Notification from a flow");
  await flows.redraw(flow, [theSwitch]);
  await untilTitles();
  await flows.untilIs(`${source}:name`, undefined);
});

test("a notification ends when its flow is disabled, and when its node is removed", async () => {
  turn(true);
  const nodes = [theSwitch, block("n1", "send-notification", { title: "One" }), block("n2", "send-notification", { title: "Two" })];
  const flow = await flows.runFlow(nodes, linked("source.on > n1.active", "source.on > n2.active"));
  await untilTitles("One", "Two");
  await flows.redraw(flow, nodes.slice(0, 2), linked("source.on > n1.active"));
  await untilTitles("One");
  await flows.browser.call(`${flow}:calls.setDisabled`, { value: true });
  await untilTitles();
});

test("the block Notifications has a number and an event for each level, and can follow one source", async () => {
  const gate = await flows.runFlow([theSwitch, block("n1", "send-notification", { title: "Old", level: "alarm" })], linked("source.pressed > n1.send()"), "Gate");
  flows.home.switch.emit("pressed");
  await untilTitles("Old");
  const nodes = [block("all", "notifications"), block("other", "notifications", { from: "somewhere else" }), block("arrived", "toggle")];
  const flow = await flows.runFlow(nodes, linked("all.alarmArrived > arrived.toggle()"));
  await flows.untilIs(`${flow}/all:outputs.alarms.value`, 1);
  await flows.untilIs(`${flow}/other:outputs.alarms.value`, 0);
  // It was there before.
  expect(await flows.read(`${flow}/arrived:outputs.on.value`)).toBe(false);
  flows.home.switch.emit("pressed");
  await flows.untilIs(`${flow}/all:outputs.alarms.value`, 2);
  await flows.untilIs(`${flow}/arrived:outputs.on.value`, true);
  expect(((await flows.read(`${flow}/all:outputs.list.value`)) as { sourceName: string }[]).map(({ sourceName }) => sourceName)).toEqual(["Gate", "Gate"]);
  await close();
  await flows.untilIs(`${flow}/all:outputs.alarms.value`, 0);
  expect(gate).toBeString();
});

test("administrators are told when a flow has stopped by itself, until it runs again", async () => {
  const checks = holdTimers(threadTimes.checkEvery);
  const busy = whenBusy();
  const flow = await flows.runFlow([theSwitch, script(`function setup() { inputs.limit.onChange(() => { ${sayBusy} while (true) {} }); }`)], linked("source.level > code.limit"), "Endless");
  flows.home.switch.patch({ outputs: { level: { value: 1 } } });
  await busy;
  await stopHanging(flows, flow, checks);
  checks.release();
  await untilTitles("The flow “Endless” has stopped");
  const [id] = Object.keys(await flows.browser.get({ type: "notification@1" }));
  const { outputs } = await flows.object(id!);
  expect([outputs.to!.value, outputs.leadsTo!.value]).toEqual([["role:administrator"], `#/${flow}`]);
  await flows.browser.call(`${flow}:calls.setDisabled`, { value: true });
  await untilTitles();
});

test("a script finds objects with all that is known about them", async () => {
  announceSensor("sensor-1", 40);
  const code = `async function setup() {
    const [sensor] = await objects.find({ type: "home.sensor", tags: { room: "hall" } });
    const { ts, ...power } = sensor.outputs.power;
    const lamp = (await objects.find("home/lamp"))[0];
    let problem = "";
    try { sensor.outputs.power.value = 3; } catch { problem = "refused"; }
    outputs.seen.value = { id: sensor.id, name: sensor.name, online: sensor.online, power, event: sensor.outputs.moved.portType, inputs: Object.keys(lamp.inputs), calls: Object.keys(lamp.calls), problem };
  }`;
  const flow = await flows.runFlow([script(code)]);
  await flows.untilIs(`${flow}/code:outputs.seen.value`, {
    id: "home/sensor-1",
    name: "Sensor sensor-1",
    online: true,
    power: { value: 40, name: "Battery", portType: "state", valueType: "number@1", unit: "%" },
    event: "event",
    inputs: ["on", "level", "effect"],
    calls: ["blink"],
    problem: "refused",
  });
});

test("a script follows all objects that fit, also those that come later, and hears when one is gone", async () => {
  const first = announceSensor("sensor-1", 40);
  const code = `const seen = [];
  const note = (text) => { seen.push(text); outputs.seen.value = [...seen]; };
  async function setup() {
    const following = objects.follow({ type: "home.sensor@1" },
      (object, before) => note(object.name + " " + before?.outputs.power.value + " " + object.outputs.power.value),
      (object) => note(object.name + " is gone"));
    await following.ready;
    note("ready");
  }`;
  const flow = await flows.runFlow([script(code)]);
  const seen = `${flow}/code:outputs.seen.value`;
  const expected = ["Sensor sensor-1 undefined 40", "ready"];
  await flows.untilIs(seen, expected);
  const second = announceSensor("sensor-2", 50);
  await flows.untilIs(seen, [...expected, "Sensor sensor-2 undefined 50"]);
  await flows.untilIs(`${flow}/code:outputs._follows.value`, 2);
  second.patch({ outputs: { power: { value: 49 } } });
  await flows.untilIs(seen, [...expected, "Sensor sensor-2 undefined 50", "Sensor sensor-2 50 49"]);
  first.remove();
  await flows.untilIs(seen, [...expected, "Sensor sensor-2 undefined 50", "Sensor sensor-2 50 49", "Sensor sensor-1 is gone"]);
  await flows.untilIs(`${flow}/code:outputs._follows.value`, 1);
});

test("a script follows any property or port by its address, also an event, and can stop", async () => {
  const sensor = announceSensor("sensor-1", 40);
  const code = `const seen = [];
  const note = (value) => { seen.push(value); outputs.seen.value = [...seen]; };
  function setup() {
    const power = objects.followValue("home/sensor-1:outputs.power.value", (value) => { note(value); if (value === 41) power.stop(); });
    objects.followValue("home/sensor-1:outputs.moved", note);
    objects.followValue("home/sensor-1:name", note);
  }`;
  const flow = await flows.runFlow([script(code)]);
  const until = async (...wanted: unknown[]) => flows.untilIs(`${flow}/code:outputs.seen.value`, wanted);
  await until(40, "Sensor sensor-1");
  sensor.patch({ outputs: { power: { value: 41 } } });
  await until(40, "Sensor sensor-1", 41);
  await flows.untilIs(`${flow}/code:outputs._follows.value`, 2);
  sensor.patch({ outputs: { power: { value: 42 } } });
  sensor.emit("moved", "left");
  await until(40, "Sensor sensor-1", 41, "left");
});

test("what goes wrong while finding is the error of the script, with its line", async () => {
  const flow = await flows.runFlow([script("function setup() {\n  objects.follow({ colour: 'red' }, () => {});\n}")]);
  const errors = async () => (await flows.read(`${flow}/code:outputs.error.value`)) as string[];
  while ((await errors()).length === 0) await Bun.sleep(5);
  expect((await errors())[0]).toMatch(/^Line 2: .*colour/);
});

test("a script may have variables with the names of what it is given", async () => {
  const flow = await flows.runFlow([script("const objects = 1, notifications = 2;\nfunction setup() { outputs.seen.value = objects + notifications; }")]);
  await flows.untilIs(`${flow}/code:outputs.seen.value`, 3);
});

test("a script sends notifications with keys of its own, and one without", async () => {
  const code = `function setup() {
    inputs.limit.onChange((value) => {
      if (value > 10) notifications.show("high", { title: "High " + value, level: "warning" });
      else notifications.end("high");
      if (value === 0) notifications.show({ title: "Nothing" });
    });
  }`;
  const other = { ...script(code), id: "other" };
  await flows.runFlow([theSwitch, script(code), other], linked("source.level > code.limit"));
  const level = (value: number) => flows.home.switch.patch({ outputs: { level: { value } } });
  level(20);
  await untilTitles("High 20");
  level(21);
  await untilTitles("High 21");
  level(0);
  await untilTitles("Nothing");
  expect(await problemOf(flows.browser.call("f1/notifications:calls.end", { source: "flow/test/notification-source" }))).toContain("only send");
});

test("the example with low batteries has one notification for each device, until it is charged or gone", async () => {
  const [first, second] = [announceSensor("sensor-1", 10), announceSensor("sensor-2", 40)];
  const warned = flows.home.client.announce("remote", { type: ["device@1"], name: "Remote", definition: { outputs: { low: { portType: "state", name: "Battery low", valueType: "boolean@1" } } }, outputs: { low: { value: true } } });
  // Some say it with a text.
  const shed = flows.home.client.announce("shed", { type: ["device@1"], name: "Shed", definition: { outputs: { state: { portType: "state", name: "Battery state", valueType: "string@1" } } }, outputs: { state: { value: "low" } } });
  const file = await Bun.file(`${import.meta.dir}/../examples/low-batteries.f1.json`).json();
  const { flows: made } = (await flows.browser.call("flow/engine:calls.importFile", { file })) as { flows: string[] };
  await flows.browser.call(`${made[0]}:calls.deploy`);
  const low = (name: string) => `${name} has a low battery`;
  await untilTitles(low("Sensor sensor-1"), low("Remote"), low("Shed"));
  shed.patch({ outputs: { state: { value: "high" } } });
  await untilTitles(low("Sensor sensor-1"), low("Remote"));
  second.patch({ outputs: { power: { value: 14 } } });
  await untilTitles(low("Sensor sensor-1"), low("Sensor sensor-2"), low("Remote"));
  // It has to be well above the limit, so that it does not come and go.
  first.patch({ outputs: { power: { value: 17 } } });
  warned.remove();
  await untilTitles(low("Sensor sensor-1"), low("Sensor sensor-2"));
  first.patch({ outputs: { power: { value: 90 } } });
  await untilTitles(low("Sensor sensor-2"));
});
