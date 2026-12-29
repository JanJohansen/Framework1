import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineType, type Client, type HistoryEntry, type RecordedOutput, type Subscription } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, secretOf, startWaiting } from "./approving.ts";
import { expectError, settle } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";

// What is recorded: suggested by plugins, decided by administrators, and read back with `get`.
let hub: TestHub;
let administrator: Client;
let acme: Client;
let folder: string;

const thermometer = defineType({
  name: "acme.thermometer@1",
  outputs: {
    temperature: { portType: "state", valueType: { type: "number@1", unit: "°C" }, recording: true },
    note: { portType: "state", valueType: "string@1" },
    pressed: { portType: "event", valueType: "string@1", recording: true },
    power: { portType: "state", valueType: "number@1" },
  },
});

const start = () => startTestHub({ approveAll: false, file: join(folder, "saved.db"), times: { offlineAfter: 20 } });

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "f1-recording-"));
  hub = await start();
  administrator = await connectAdministrator(hub, "browser-1");
  acme = await connectApproved("acme");
});

afterEach(async () => {
  await hub.stop();
  await rm(folder, { recursive: true, force: true });
});

async function connectApproved(name: string): Promise<Client> {
  const { connected } = await startWaiting(hub, name);
  await administrator.call(`client/${name}:calls.approve`);
  return connected;
}

/** The values in the history of an output of `acme/a`, with `missing` for a gap. */
async function valuesOf(output: string, id = "acme/a"): Promise<unknown[]> {
  const { entries } = await administrator.get(`${id}:outputs.${output}`, { history: {} });
  return entries.map((entry: HistoryEntry) => ("value" in entry ? entry.value : "missing"));
}
const recordingOf = async (output: string) => (await administrator.get(`acme/a:outputs.${output}`, { history: {} })).recording;

test("an output is recorded as its type suggests, and one without a suggestion is not", async () => {
  const a = acme.announce("a", { type: [thermometer], outputs: { temperature: { value: 20 }, note: { value: "x" } } });
  a.patch({ outputs: { temperature: { value: 21 }, note: { value: "y" } } });
  await settle(acme);
  expect(await valuesOf("temperature")).toEqual([20, 21]);
  expect(await valuesOf("note")).toEqual([]);
  expect(await recordingOf("temperature")).toBe("numbers");
  expect(await recordingOf("note")).toBe("off");
});

test("an object can suggest it for its own outputs, also for those of a type", async () => {
  acme.announce("a", {
    type: [thermometer],
    definition: { outputs: { humidity: { portType: "state", valueType: "number@1", recording: true }, note: { portType: "state", valueType: "string@1", recording: true } } },
    outputs: { humidity: { value: 40 }, note: { value: "x" } },
  });
  await settle(acme);
  expect(await valuesOf("humidity")).toEqual([40]);
  expect(await valuesOf("note")).toEqual(["x"]);
});

test("the most specific choice counts, and taking it away brings back the one before", async () => {
  acme.announce("a", { type: [thermometer], outputs: { temperature: { value: 20 }, note: { value: "x" } } });
  await settle(acme);
  const steps = [
    ["type/acme.thermometer@1", { all: false }, "off", "off"],
    ["type/acme.thermometer@1", { "outputs.note": true }, "off", "texts"],
    ["acme/a", { all: true }, "numbers", "texts"],
    ["acme/a", { "outputs.temperature": false }, "off", "texts"],
    ["acme/a", { all: null }, "off", "texts"],
    ["acme/a", { "outputs.temperature": null }, "off", "texts"],
    ["type/acme.thermometer@1", { all: null }, "numbers", "texts"],
    ["type/acme.thermometer@1", { "outputs.note": null }, "numbers", "off"],
  ] as const;
  for (const [id, recording, temperature, note] of steps) {
    await administrator.patch(id, { recording });
    expect([await recordingOf("temperature"), await recordingOf("note")]).toEqual([temperature, note]);
  }
});

test("choosing takes effect at once: the value now is recorded, and stopping leaves a gap", async () => {
  const a = acme.announce("a", { type: [thermometer], outputs: { note: { value: "before" } } });
  await settle(acme);
  await administrator.patch("acme/a", { recording: { "outputs.note": true } });
  a.patch({ outputs: { note: { value: "after" } } });
  await settle(acme);
  await administrator.patch("acme/a", { recording: { "outputs.note": false } });
  a.patch({ outputs: { note: { value: "not seen" } } });
  await settle(acme);
  expect(await valuesOf("note")).toEqual(["before", "after", "missing"]);
});

test("only an administrator chooses, and only something that exists", async () => {
  acme.announce("a", { type: [thermometer] });
  const device = await connectApproved("kitchen");
  await expectError(device.patch("acme/a", { recording: { all: true } }), "not-allowed");
  await expectError(acme.patch("acme/a", { recording: { all: true } }), "not-allowed");
  await expectError(administrator.patch("acme/a", { recording: { all: "numbers" as never } }), "invalid");
  await expectError(administrator.patch("acme/a", { recording: { note: true } }), "invalid");
  await expectError(administrator.patch("acme/a", { recording: { "outputs._traffic": true } }), "invalid");
  await expectError(administrator.patch("acme/missing", { recording: { all: true } }), "not-found");
  expect(await administrator.get("acme/a")).not.toHaveProperty("recording");
});

test("choices and history survive a restart of F1, and the owner cannot take a choice away", async () => {
  acme.announce("a", { type: [thermometer], outputs: { note: { value: "first", ts: 1000 } } });
  await settle(acme);
  await administrator.patch("acme/a", { recording: { "outputs.note": true } });
  await administrator.patch("type/acme.thermometer@1", { recording: { "outputs.power": true } });
  acme.announce("a", { type: [thermometer], outputs: { note: { value: "first", ts: 1000 } } });
  await settle(acme);
  await hub.stop();
  hub = await start();
  administrator = await hub.connect("browser-1", { secret: secretOf("browser-1") });
  acme = await hub.connect("acme", { secret: secretOf("acme") });
  const newer = defineType({ ...thermometer, description: "A newer version" });
  acme.announce("a", { type: [newer], outputs: { note: { value: "second" }, power: { value: 5 } } });
  await settle(acme);
  expect(await administrator.get("acme/a:recording")).toEqual({ "outputs.note": true });
  expect(await valuesOf("note")).toEqual(["first", "missing", "second"]);
  expect(await valuesOf("power")).toEqual([5]);
});

test("an event that is recorded is asked for although nobody subscribes, and is not lost", async () => {
  const a = acme.announce("a", { type: [thermometer] });
  await settle(acme, administrator);
  expect(hub.subscriptions("acme/a:outputs.pressed")).toEqual({ clients: 0, ownerAsked: true });
  await settle(acme);
  a.emit("pressed", "short");
  a.emit("pressed", "short");
  a.emitAt(1000, "pressed", "earlier");
  await settle(acme);
  expect(await valuesOf("pressed")).toEqual(["earlier", "short", "short"]);
  await administrator.patch("type/acme.thermometer@1", { recording: { "outputs.pressed": false } });
  expect(hub.subscriptions("acme/a:outputs.pressed").ownerAsked).toBe(false);
});

test("an on-demand value is followed only while it is recorded", async () => {
  const a = acme.announce("a", { type: [thermometer], outputs: { power: { onDemand: true } } });
  await settle(acme, administrator);
  expect(hub.subscriptions("acme/a:outputs.power").ownerAsked).toBe(false);
  await administrator.patch("acme/a", { recording: { "outputs.power": true } });
  await settle(acme);
  a.patch({ outputs: { power: { value: 100 } } });
  a.patch({ outputs: { power: { value: 200 } } });
  await settle(acme);
  expect(await valuesOf("power")).toEqual([100, 200]);
});

test("an object that goes offline has a gap, but not if the value was the same all the time", async () => {
  acme.announce("a", { type: [thermometer], outputs: { temperature: { value: 20, ts: 1000 }, note: { value: "x", ts: 1000 } } });
  await settle(acme);
  await administrator.patch("acme/a", { recording: { "outputs.note": true } });
  acme.close();
  await Bun.sleep(80);
  await settle(administrator);
  expect(await valuesOf("temperature")).toEqual([20, "missing"]);
  acme = await hub.connect("acme", { secret: secretOf("acme") });
  acme.announce("a", { type: [thermometer], outputs: { temperature: { value: 20, ts: 1000 }, note: { value: "y" } } });
  await settle(acme);
  expect(await valuesOf("temperature")).toEqual([20]);
  expect(await valuesOf("note")).toEqual(["x", "missing", "y"]);
});

test("the three policies are objects, and an administrator can change how long they keep things", async () => {
  const policies = await administrator.get({ type: "recording-policy@1" });
  expect(Object.keys(policies).sort()).toEqual(["policy/choices", "policy/numbers", "policy/texts"]);
  expect(await administrator.get("policy/numbers:config")).toEqual({ everyEntry: 30, eachHour: 365, eachDay: 1825 });
  await administrator.patch("policy/numbers", { config: { eachDay: 36_500 } });
  expect(await administrator.get("policy/numbers:config")).toEqual({ everyEntry: 30, eachHour: 365, eachDay: 36_500 });
  await expectError(acme.patch("policy/numbers", { config: { eachDay: 1 } }), "not-allowed");
});

test("the policy follows from the type of value, and that of an event from its data", async () => {
  const port = (portType: string, valueType?: unknown) => ({ portType, ...(valueType !== undefined && { valueType }), recording: true });
  const choice = { type: "enum@1", choices: [{ value: "eco" }] };
  const outputs = {
    level: port("state", "number@1"), on: port("state", "boolean@1"), mode: port("state", choice), note: port("state", "string@1"), place: port("state", "json@1"),
    counted: port("event", "number@1"), pressed: port("event", choice), said: port("event", "string@1"), rang: port("event"),
  };
  acme.announce("a", { type: ["thing@1"], definition: { outputs } } as never);
  await settle(acme);
  const policies = Object.fromEntries(await Promise.all(Object.keys(outputs).map(async (output) => [output, await recordingOf(output)])));
  expect(policies).toEqual({ level: "numbers", on: "choices", mode: "choices", note: "texts", place: "texts", counted: "numbers", pressed: "choices", said: "texts", rang: "choices" });
});

test("a plugin that names a policy is refused", async () => {
  const errors: string[] = [];
  acme.onError((error) => errors.push(error.message));
  acme.announce("b", { type: ["thing@1"], definition: { outputs: { level: { portType: "state", valueType: "number@1", recording: "measurement" } } } } as never);
  await settle(acme);
  expect(errors.join()).toContain('"recording"');
});

test("an administrator deletes the history of a port or of an object, and F1 says how much there is", async () => {
  const a = acme.announce("a", { type: [thermometer], outputs: { temperature: { value: 20 } } });
  a.patch({ outputs: { temperature: { value: 21 } } });
  await settle(acme);
  expect(await valuesOf("temperature")).toEqual([20, 21]);
  await expectError(acme.call("f1/history:calls.delete", { target: "acme/a" }), "not-allowed");
  await administrator.call("f1/history:calls.delete", { target: "acme/a:outputs.temperature" });
  expect(await valuesOf("temperature")).toEqual([21]);
  a.patch({ outputs: { temperature: { value: 22 } } });
  await settle(acme);
  await administrator.call("f1/history:calls.delete", { target: "acme/a" });
  expect(await valuesOf("temperature")).toEqual([22]);
  const { outputs } = await administrator.get("f1/history");
  expect(outputs).toMatchObject({ error: { value: [] }, ports: { value: 2 }, size: { value: expect.any(Number) } });
});

test("F1 lists what is recorded with its policy and its size, only while somebody follows it", async () => {
  const a = acme.announce("a", { type: [thermometer], outputs: { temperature: { value: 20 }, note: { value: "x" } } });
  a.patch({ outputs: { temperature: { value: 21 } } });
  await settle(acme);
  // Also somebody who is not an administrator.
  const list = acme.subscribe("f1/history:outputs._recorded.value") as Subscription<RecordedOutput[] | null>;
  await list.ready;
  while (!list.data) await Bun.sleep(1);
  expect(list.data).toEqual([
    { address: "acme/a:outputs.pressed", valueGroup: "event", policy: "texts", entries: 0, bytes: 0 },
    { address: "acme/a:outputs.temperature", valueGroup: "number", policy: "numbers", entries: 2, bytes: expect.any(Number), since: expect.any(Number) },
  ]);
  // A choice is seen soon, and what was recorded before is still there.
  await administrator.patch("acme/a", { recording: { "outputs.temperature": false, "outputs.note": true } });
  while (list.data!.length < 3) await Bun.sleep(5);
  expect(list.data!.map(({ address, policy }) => [address.split(".")[1], policy])).toEqual([["note", "texts"], ["pressed", "texts"], ["temperature", "off"]]);
  a.remove();
  while (list.data!.length > 1) await Bun.sleep(5);
  // What it was is known from its history.
  expect(list.data![0]).toMatchObject({ address: "acme/a:outputs.temperature", valueGroup: "number", policy: "off" });
  list.cancel();
  await settle(acme);
  expect(await administrator.get("f1/history:outputs._recorded")).toEqual({ onDemand: true });
});

test("each output in the list has the value group, from its value type or from what it is", async () => {
  const state = (valueType: unknown) => ({ portType: "state", valueType });
  const definition = { outputs: { on: state("boolean@1"), mode: state({ type: "enum@1", choices: [{ value: "eco" }] }), note: state("string@1"), level: state("number@1"), when: state("timestamp@1"), rang: { portType: "event", valueType: "number@1" } } };
  const values = { on: true, mode: "eco", note: "x", level: 5, when: 1, free: "nobody has described it" };
  const a = acme.announce("a", { type: ["thing@1"], definition, outputs: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { value }])) } as never);
  await settle(acme);
  await administrator.patch("acme/a", { recording: { all: true } });
  await settle(acme);
  const list = acme.subscribe("f1/history:outputs._recorded.value") as Subscription<RecordedOutput[] | null>;
  const valueGroups = () => Object.fromEntries((list.data ?? []).map(({ address, valueGroup }) => [address.split(".")[1], valueGroup]));
  while (Object.keys(valueGroups()).length < 8) await Bun.sleep(5);
  expect(valueGroups()).toEqual({ on: "boolean", mode: "choice", note: "text", level: "number", when: "other", rang: "event", free: "text", error: "other" });
  list.cancel();
  a.remove();
});

test("history can be read of an object that is gone, and not of something that is no output", async () => {
  const a = acme.announce("a", { type: [thermometer], outputs: { temperature: { value: 20 } } });
  await settle(acme);
  a.remove();
  await settle(acme);
  expect(await valuesOf("temperature")).toEqual([20, "missing"]);
  for (const address of ["acme/a", "acme/a:inputs.x", "acme/a:outputs.temperature.value"]) await expectError(administrator.get(address, { history: {} }), "invalid");
});

test("a question about history with the wrong form is refused", async () => {
  const client = await connectRawClient(hub.url, "browser-1", secretOf("browser-1"));
  const wrong = [5, { entries: "many" }, { seconds: -1 }, { from: "yesterday" }, { entries: 5, seconds: 5 }, { maxEntries: 0 }];
  for (const history of wrong) {
    client.send({ op: "get", request: 1, address: "acme/a:outputs.temperature", history });
    expect(await client.next()).toMatchObject({ op: "reply", request: 1, error: { code: "invalid" } });
  }
  client.send({ op: "subscribe", request: 2, address: "acme/a:outputs.temperature", history: { entries: 5 } });
  expect(await client.next()).toMatchObject({ request: 2, error: { code: "invalid", message: expect.stringContaining('"get"') } });
});
