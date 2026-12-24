import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  connect,
  colorLight,
  colorTemperatureLight,
  defineType,
  defineValueType,
  dimmableLight,
  light,
  switchable,
  type Client,
  type F1Error,
} from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";
import { startRelay } from "./relay.ts";

const heatPump = defineType({
  name: "acme.heat-pump@1",
  description: "A heat pump from Acme",
  outputs: {
    power: { portType: "state", valueType: { type: "number@1", unit: "W" }, description: "Power used right now" },
    defrosted: { portType: "event" },
  },
});

let hub: TestHub;
let plugin: Client;
let browser: Client;
let errors: { code: string; message: string; address: string | undefined }[];

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("acme");
  browser = await hub.connect("browser-1");
  errors = [];
  plugin.onError(({ code, message }: F1Error, { address }) => errors.push({ code, message, address }));
});

afterEach(async () => {
  await hub.stop();
});

test("a definition is plain data", () => {
  expect(JSON.parse(JSON.stringify(heatPump))).toEqual({
    name: "acme.heat-pump@1",
    description: "A heat pump from Acme",
    outputs: {
      power: { portType: "state", valueType: { type: "number@1", unit: "W" }, description: "Power used right now" },
      defrosted: { portType: "event" },
    },
  });
  const temperature = defineValueType({ name: "climate.temperature@1", valueType: { type: "number@1", unit: "°C" } });
  expect(temperature).toEqual({ name: "climate.temperature@1", valueType: { type: "number@1", unit: "°C" } });
});

test("a type becomes an object owned by F1 the first time an object uses it", async () => {
  await expectError(browser.get("type/acme.heat-pump@1"), "not-found");
  const pump = plugin.announce("pump-1", { type: [heatPump], outputs: { power: { value: 900 } } });
  await settle(plugin);

  expect(await browser.get("acme/pump-1")).toMatchObject({ type: ["acme.heat-pump@1"], outputs: { power: { value: 900 } } });
  const type: unknown = {
    id: "type/acme.heat-pump@1",
    type: ["type@1"],
    description: "A heat pump from Acme",
    owner: "f1",
    online: true,
    persist: true,
    definition: {
      outputs: {
        power: { portType: "state", valueType: { type: "number@1", unit: "W" }, description: "Power used right now" },
        defrosted: { portType: "event" },
      },
    },
    outputs: { error: { value: [], ts: expect.any(Number) } },
  };
  expect((await browser.get("type/acme.heat-pump@1")) as unknown).toEqual(type);

  pump.remove();
  plugin.close();
  await settle(browser);
  expect((await browser.get("type/acme.heat-pump@1")) as unknown).toEqual(type);
});

test("a definition is sent once, however many objects use it", async () => {
  const relay = await startRelay(hub.url);
  const other = await connect({ url: relay.url, name: "other" });
  other.announce("pump-1", { type: [heatPump] });
  other.announce("pump-2", { type: [heatPump] }).patch({ type: [heatPump, switchable] });
  await settle(other);
  const sent = relay.takeSent() as { op: string; address: string }[];
  expect(sent.slice(1).map(({ op, address }) => `${op} ${address}`)).toEqual([
    "set type/acme.heat-pump@1",
    "set other/pump-1",
    "set other/pump-2",
    "set type/switchable@1",
    "patch other/pump-2",
  ]);
  other.close();
  await relay.stop();
});

test("a value type becomes an object too, also when it is used inside another", async () => {
  const temperature = defineValueType({ name: "climate.temperature@1", description: "Of the air", valueType: { type: "number@1", unit: "°C" } });
  const limits = defineValueType({
    name: "climate.limits@1",
    valueType: { type: "record@1", fields: { lowest: temperature, highest: temperature } },
  });
  const room = defineType({
    name: "climate.room@1",
    outputs: {
      limits: { portType: "state", valueType: limits },
      latest: { portType: "state", valueType: { type: "list@1", items: temperature } },
    },
  });
  plugin.announce("kitchen", { type: [room], outputs: { limits: { value: { lowest: 18, highest: 22 } }, latest: { value: [20, 21] } } });
  await settle(plugin);

  expect(errors).toEqual([]);
  expect(await browser.get("value-type/climate.temperature@1")).toMatchObject({
    type: ["value-type@1"],
    owner: "f1",
    description: "Of the air",
    definition: { valueType: { type: "number@1", unit: "°C" } },
  });
  expect(await browser.get("value-type/climate.limits@1:definition")).toEqual({
    valueType: { type: "record@1", fields: { lowest: "climate.temperature@1", highest: "climate.temperature@1" } },
  });
  expect(await browser.get("type/climate.room@1:definition.outputs")).toEqual({
    limits: { portType: "state", valueType: "climate.limits@1" },
    latest: { portType: "state", valueType: { type: "list@1", items: "climate.temperature@1" } },
  });
});

test("the shared types for lamps have the ports from the design", async () => {
  plugin.announce("lamp-3", {
    type: [colorLight, colorTemperatureLight, dimmableLight, light, switchable],
    outputs: {
      on: { value: true },
      brightness: { value: 50 },
      colorTemperature: { value: 2700 },
      color: { value: { red: 255, green: 200, blue: 0 } },
    },
  });
  await settle(plugin);
  expect(errors).toEqual([]);

  const portsOf = async (name: string) => ((await browser.get(`type/${name}`)).definition ?? {}).outputs;
  expect(await portsOf("switchable@1")).toMatchObject({ on: { portType: "state", valueType: "boolean@1" } });
  expect(await portsOf("light@1")).toBeUndefined();
  expect(await portsOf("dimmable-light@1")).toMatchObject({ brightness: { valueType: { type: "number@1", min: 0, max: 100, unit: "%" } } });
  expect(await portsOf("color-temperature-light@1")).toMatchObject({ colorTemperature: { valueType: { type: "number@1", unit: "K" } } });
  expect(await portsOf("color-light@1")).toMatchObject({ color: { valueType: "rgb-color@1" } });
  const part = { type: "number@1", min: 0, max: 255 };
  expect(await browser.get("value-type/rgb-color@1:definition.valueType")).toMatchObject({
    type: "record@1",
    fields: { red: part, green: part, blue: part },
  });
});

test("an object can describe ports of its own, and change them", async () => {
  const definition = { outputs: { state: { portType: "state", valueType: { type: "number@1", unit: "°C" } } } } as const;
  const sensor = plugin.announce("outside", { type: [light], definition, outputs: { state: { value: 21.5 } } });
  await settle(plugin);
  expect(await browser.get("acme/outside:definition")).toEqual(definition);
  expect(await browser.get("acme/outside:outputs.state.value")).toBe(21.5);

  sensor.patch({ definition: null });
  await settle(plugin);
  await expectError(browser.get("acme/outside:definition"), "not-found");
  expect(errors).toEqual([]);
});

test("a port that two types describe in the same way is one port", async () => {
  const speaker = defineType({ name: "acme.speaker@1", outputs: { on: { ...switchable.outputs.on, valueType: "boolean@1" } } });
  plugin.announce("radio", { type: [switchable, speaker], outputs: { on: { value: true } } });
  await settle(plugin);
  expect(errors).toEqual([]);
  expect(await browser.get("acme/radio:outputs.on.value")).toBe(true);
});

test("an object is refused when a port is described in two ways, and the error names the port and both sources", async () => {
  const dial = defineType({ name: "acme.dial@1", outputs: { on: { portType: "state", valueType: "number@1" } } });
  plugin.announce("radio", { type: ["other@1", switchable, dial] });
  await settle(plugin);
  expect(errors).toEqual([{ code: "conflict", message: expect.any(String), address: "acme/radio" }]);
  for (const part of ['"on"', "switchable@1", "acme.dial@1"]) expect(errors[0]!.message).toContain(part);
  await expectError(browser.get("acme/radio"), "not-found");

  plugin.announce("lamp", { type: ["switchable@1"], definition: { outputs: { on: { portType: "event" } } } });
  await settle(plugin);
  expect(errors[1]).toMatchObject({ code: "conflict", address: "acme/lamp" });
  for (const part of ['"on"', "switchable@1", "its own definition"]) expect(errors[1]!.message).toContain(part);
});

test("the names and texts of a shared type can be improved, without a conflict with what is already saved", async () => {
  const older = defineType({ name: "signal@1", description: "Older", outputs: { on: { portType: "state", valueType: "boolean@1", description: "On" } } });
  const newer = defineType({
    name: "signal@1",
    description: "Something that signals",
    inputs: { on: { portType: "state", valueType: "boolean@1" } },
    outputs: { on: { portType: "state", valueType: "boolean@1", name: "On", description: "Whether it signals" } },
  });
  plugin.announce("a", { type: [older] });
  await settle(plugin);
  const other = await hub.connect("other");
  other.announce("b", { type: [newer] });
  await settle(other);
  expect(await browser.get("type/signal@1")).toMatchObject({
    description: "Something that signals",
    definition: { inputs: { on: { portType: "state" } }, outputs: { on: { name: "On", description: "Whether it signals" } } },
  });
  // What it means still cannot be changed by somebody who does not own it.
  plugin.announce("c", { type: [defineType({ name: "signal@1", outputs: { on: { portType: "event" } } })] });
  await settle(plugin);
  expect(errors).toEqual([{ code: "conflict", message: expect.stringContaining('"on"'), address: "type/signal@1" }]);
});

test("another name for the same port is no conflict, and counts for that object", async () => {
  // Another plugin can have improved the texts of the type since this one was built.
  plugin.announce("lamp", { type: [switchable], definition: { outputs: { on: { ...switchable.outputs.on, name: "Power", description: "Whether it gets power" } } } });
  await settle(plugin);
  expect(errors).toEqual([]);
  expect((await browser.describe("acme/lamp")).outputs.on).toMatchObject({ name: "Power", description: "Whether it gets power" });
});

test("a client cannot change what a type says about configuration, such as that a text is secret", async () => {
  const other = await connectRawClient(hub.url, "other");
  const owner = await connectRawClient(hub.url, "bridge");
  const send = async (client: typeof other, address: string, description: string, token: object) => {
    client.send({ op: "set", request: 1, address, data: { type: ["type@1"], definition: { config: { token: { valueType: "string@1", description, ...token } } } } });
    expect(await client.next()).toMatchObject({ op: "reply", request: 1 });
  };
  for (const name of ["bridge.hub@1", "account@1"]) {
    await send(owner, `type/${name}`, "The access token", { secret: true });
    await send(other, `type/${name}`, "Better", { secret: false, default: "known" });
    const { token } = (await browser.get(`type/${name}`) as { definition: { config: Record<string, object> } }).definition.config;
    // The texts of a shared type are for everybody to improve, and those of a plugin are its own.
    expect(token).toEqual({ valueType: "string@1", description: name === "account@1" ? "Better" : "The access token", secret: true });
  }
});

test("a change that gives an object two descriptions of a port is refused, and the object stays as it was", async () => {
  plugin.announce("lamp", { type: [switchable] });
  await settle(plugin);
  const definition = { outputs: { on: { portType: "event" } } } as const;
  await expectError(plugin.patch("acme/lamp", { name: "New name", definition }), "conflict");
  expect(await browser.get("acme/lamp")).not.toHaveProperty("name");
});

test("a type or an object that describes the output error, or gives an output a default value, is refused", async () => {
  const client = await connectRawClient(hub.url, "raw");
  const refused = async (outputs: object, word: string) => {
    client.send({ op: "set", request: 1, address: "type/raw.lamp@1", data: { type: ["type@1"], definition: { outputs } } });
    expect(await client.next()).toMatchObject({ error: { code: "invalid", message: expect.stringContaining(word) } });
    client.send({ op: "set", request: 2, address: "raw/lamp", data: { type: ["lamp@1"], definition: { outputs } } });
    expect(await client.next()).toMatchObject({ error: { code: "invalid", message: expect.stringContaining(word) } });
  };
  await refused({ error: { portType: "state", valueType: "string@1" } }, "error");
  await refused({ on: { portType: "state", valueType: { type: "boolean@1", default: true } } }, "default");
  for (const [address, type] of [["type/raw.lamp@1", "type@1"], ["raw/lamp", "lamp@1"]] as const) {
    const inputs = { on: { portType: "state", valueType: { type: "boolean@1", default: true } } };
    client.send({ op: "set", request: 3, address, data: { type: [type], definition: { inputs } } });
    expect(await client.next()).toMatchObject({ error: { code: "invalid", message: expect.stringContaining("default") } });
  }
  const fields = { red: { type: "number@1", default: 0 } };
  await refused({ colors: { portType: "state", valueType: { type: "list@1", items: { type: "record@1", fields } } } }, "default");
});

test("a definition with the wrong form is refused", async () => {
  const client = await connectRawClient(hub.url, "raw");
  const wrong = [
    { outputs: { on: { portType: "call", valueType: "boolean@1" } } },
    { outputs: { on: { portType: "state" } } },
    { outputs: { on: { portType: "state", valueType: "boolean" } } },
    { outputs: { on: { portType: "state", valueType: { min: 0 } } } },
    { outputs: { mode: { portType: "state", valueType: { type: "enum@1" } } } },
    { outputs: { mode: { portType: "state", valueType: { type: "enum@1", choices: ["auto"] } } } },
    { outputs: { on: "boolean@1" } },
    { outputs: { on: { portType: "state", valueType: "boolean@1", name: 5 } } },
    { calls: { blink: { name: "" } } },
    { inputs: { on: { portType: "event", valueType: "boolean@1" } } },
    { inputs: { on: { portType: "state" } } },
    { inputs: { on: "boolean@1" } },
    { callOuts: { ring: {} } },
    "boolean@1",
  ];
  for (const definition of wrong) {
    client.send({ op: "set", request: 1, address: "type/raw.lamp@1", data: { type: ["type@1"], definition } });
    expect(await client.next()).toMatchObject({ error: { code: "invalid" } });
  }
  client.send({ op: "set", request: 1, address: "type/raw.lamp", data: { type: ["type@1"] } });
  expect(await client.next()).toMatchObject({ error: { code: "invalid", message: expect.stringContaining("raw.lamp") } });
  client.send({ op: "set", request: 1, address: "value-type/raw.lamp@1", data: { type: ["value-type@1"], definition: {} } });
  expect(await client.next()).toMatchObject({ error: { code: "invalid" } });
});

test("a type that exists can get more ports, but only its own plugin can change what it says", async () => {
  const on = { portType: "state", valueType: "boolean@1" } as const;
  const changed = { portType: "state", valueType: "number@1" } as const;
  const power = { portType: "state", valueType: "number@1" } as const;
  const other = await hub.connect("other");
  const refused: string[] = [];
  other.onError(({ code }, { address }) => refused.push(`${code} ${address}`));

  plugin.announce("plug-1", { type: [defineType({ name: "acme.plug@1", outputs: { on } })] });
  await settle(plugin);
  other.announce("plug-1", { type: [defineType({ name: "acme.plug@1", outputs: { power } })] });
  await settle(other);
  expect(await browser.get("type/acme.plug@1:definition.outputs")).toEqual({ on, power });

  other.announce("plug-2", { type: [defineType({ name: "acme.plug@1", outputs: { on: changed } })] });
  await settle(other);
  expect(refused).toEqual(["conflict type/acme.plug@1"]);
  expect(await browser.get("type/acme.plug@1:definition.outputs")).toEqual({ on, power });

  plugin.announce("plug-1", { type: [defineType({ name: "acme.plug@1", outputs: { on: changed } })] });
  await settle(plugin);
  expect(await browser.get("type/acme.plug@1:definition.outputs")).toEqual({ on: changed });
});

test("nobody can remove a type, or take a name that F1 uses for its own objects", async () => {
  plugin.announce("pump-1", { type: [heatPump] });
  await settle(plugin);
  await expectError(plugin.patch("type/acme.heat-pump@1", null), "not-allowed");
  for (const name of ["type", "value-type", "client", "plugin", "f1", "IDX"]) {
    expect(await expectError(hub.connect(name), "invalid")).toContain("name");
  }
});

test("the owner is not asked for an output that is described as a state", async () => {
  plugin.announce("pump-1", { type: [heatPump] });
  await settle(plugin);
  await Promise.all(["power", "defrosted", "unknown"].map((output) => browser.subscribe(`acme/pump-1:outputs.${output}`).ready));
  expect(hub.subscriptions("acme/pump-1:outputs.power")).toEqual({ clients: 1, ownerAsked: false });
  expect(hub.subscriptions("acme/pump-1:outputs.defrosted")).toEqual({ clients: 1, ownerAsked: true });
  expect(hub.subscriptions("acme/pump-1:outputs.unknown")).toEqual({ clients: 1, ownerAsked: true });
});
