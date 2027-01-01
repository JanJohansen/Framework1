import { afterEach, beforeEach, expect, test } from "bun:test";
import type { LiveObject } from "@f1/sdk";
import { holdTimers } from "@f1/test-hub";
import { behaviours } from "../src/plugin-server/behaviours.ts";
import { connectNodes } from "../src/plugin-server/node-f1.ts";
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

test("the output error of an object is linked to a notification, which is there and says what is wrong until nothing is", async () => {
  await flows.runFlow([theSwitch, block("n1", "send-notification", { title: "The switch has a problem" })], linked("source.error > n1.errors"));
  const texts = async () => Promise.all(Object.keys(await flows.browser.get({ type: "notification@1" })).map((id) => flows.browser.get(`${id}:outputs.text.value`).catch(() => undefined)));
  flows.home.switch.patch({ outputs: { error: { value: ["No contact", "The battery is low"] } } });
  await untilTitles("The switch has a problem");
  expect(await texts()).toEqual(["No contact\nThe battery is low"]);
  flows.home.switch.patch({ outputs: { error: { value: ["No contact"] } } });
  while ((await texts())[0] !== "No contact") await Bun.sleep(5);
  flows.home.switch.patch({ outputs: { error: { value: [] } } });
  await untilTitles();
});

test("a block also tells it when somebody has closed the notification before the block could subscribe to it", async () => {
  const emitted: string[] = [];
  const nodes = connectNodes(async (message) => {
    if (message.is !== "ask") return;
    // The engine is in another thread, so it never answers in the same moment.
    await Promise.resolve();
    // The subscription finds nothing, since the notification is gone.
    if (message.ask.what === "subscribe") nodes.receive({ do: "change", subscription: message.ask.subscription, change: {} });
    nodes.answer({ do: "answer", request: message.request, value: message.ask.what === "show" ? "notification/1" : undefined });
  });
  const context = { settings: { title: "The gate is open", text: "", level: "warning", to: "everybody" }, inputs: { active: true }, outputs: {}, emit: (name: string) => emitted.push(name), f1: nodes.forNode("n1", (what) => what()) };
  await behaviours["flow.send-notification@1"]!(context as unknown as Parameters<(typeof behaviours)[string]>[0]).input!("active", true, false);
  expect(emitted).toEqual(["closed"]);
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

test("a script gets objects by their address or a query, and what their types say about them, as any other client", async () => {
  announceSensor("sensor-1", 40);
  const code = `async function setup() {
    const found = await f1.get({ type: "home.sensor", tags: { room: "hall" } });
    const sensor = found["home/sensor-1"];
    const described = await f1.describe(sensor.id);
    const problems = [];
    for (const modify of [() => f1.patch("home/lamp", {}), () => f1.call("home/lamp:calls.blink"), () => f1.announce("lamp", {})]) try { modify(); } catch (error) { problems.push(error.message.slice(0, 29)); }
    outputs.seen.value = { ids: Object.keys(found), name: sensor.name, online: sensor.online, level: await f1.get("home/sensor-1:outputs.power.value"), whole: (await f1.get("home/sensor-1")).outputs.power.value, power: described.outputs.power, calls: Object.keys((await f1.describe("home/lamp")).calls), problems };
  }`;
  const flow = await flows.runFlow([script(code)]);
  await flows.untilIs(`${flow}/code:outputs.seen.value`, {
    ids: ["home/sensor-1"],
    name: "Sensor sensor-1",
    online: true,
    level: 40,
    whole: 40,
    power: { portType: "state", valueType: { type: "number@1", unit: "%" }, name: "Battery" },
    calls: ["blink"],
    problems: Array(3).fill("A script cannot modify object"),
  });
});

test("a script subscribes to a query, and gets a patch when something changes, comes or is gone, while data has all of it", async () => {
  const first = announceSensor("sensor-1", 40);
  const code = `const seen = [];
  const note = (text) => { seen.push(text); outputs.seen.value = [...seen]; };
  async function setup() {
    const sensors = f1.subscribe({ type: "home.sensor@1" }, ["outputs.power.value"]);
    sensors.onChange((patch) => {
      for (const [id, change] of Object.entries(patch)) note([id, change?.name ?? null, change?.outputs.power.value ?? null, Object.keys(sensors.data).length]);
    });
    await sensors.ready;
    note("ready");
  }`;
  const flow = await flows.runFlow([script(code)]);
  const seen = `${flow}/code:outputs.seen.value`;
  const expected: unknown[] = [["home/sensor-1", "Sensor sensor-1", 40, 1], "ready"];
  await flows.untilIs(seen, expected);
  const second = announceSensor("sensor-2", 50);
  expected.push(["home/sensor-2", "Sensor sensor-2", 50, 2]);
  await flows.untilIs(seen, expected);
  await flows.untilIs(`${flow}/code:outputs._subscriptions.value`, 2);
  second.patch({ outputs: { power: { value: 49 } } });
  // Only what is different, so its name is not there again.
  expected.push(["home/sensor-2", null, 49, 2]);
  await flows.untilIs(seen, expected);
  first.remove();
  expected.push(["home/sensor-1", null, null, 1]);
  await flows.untilIs(seen, expected);
  await flows.untilIs(`${flow}/code:outputs._subscriptions.value`, 1);
});

test("a script subscribes to any property or port by its address, also an event, and can cancel", async () => {
  const sensor = announceSensor("sensor-1", 40);
  const code = `const seen = [];
  const note = (value) => { seen.push(value); outputs.seen.value = [...seen]; };
  function setup() {
    const power = f1.subscribe("home/sensor-1:outputs.power.value");
    power.onChange((value) => { note(value); if (power.data === 41) power.cancel(); });
    f1.subscribe("home/sensor-1:outputs.moved").onEvent(({ data }) => note(data));
    f1.subscribe("home/sensor-1:name").onChange(note);
  }`;
  const flow = await flows.runFlow([script(code)]);
  const until = async (...wanted: unknown[]) => flows.untilIs(`${flow}/code:outputs.seen.value`, wanted);
  await until(40, "Sensor sensor-1");
  sensor.patch({ outputs: { power: { value: 41 } } });
  await until(40, "Sensor sensor-1", 41);
  await flows.untilIs(`${flow}/code:outputs._subscriptions.value`, 2);
  sensor.patch({ outputs: { power: { value: 42 } } });
  sensor.emit("moved", "left");
  await until(40, "Sensor sensor-1", 41, "left");
});

test("a script that was written for the API before is told what to write instead", async () => {
  const flow = await flows.runFlow([script("function setup() {\n  objects.follow({ type: 'device' }, () => {});\n}")]);
  const errors = async () => (await flows.read(`${flow}/code:outputs.error.value`)) as string[];
  while ((await errors()).length === 0) await Bun.sleep(5);
  expect((await errors())[0]).toMatch(/^Line 2: Write f1.subscribe/);
});

test("what goes wrong while subscribing is the error of the script, with its line", async () => {
  const flow = await flows.runFlow([script("function setup() {\n  f1.subscribe({ colour: 'red' });\n}")]);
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
