import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { defineType, inWords, typeNamesFrom, typeNamesIn, type Client, type F1Error } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { settle, until } from "./helpers.ts";

// A type can say what people call one object of it, and several. It never counts as a part of what the type means.

let hub: TestHub;
let plugin: Client;
let other: Client;
const refused: string[] = [];

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("acme");
  other = await hub.connect("other");
  refused.length = 0;
  for (const client of [plugin, other]) client.onError(({ code, message }: F1Error) => refused.push(`${code}: ${message}`));
});

afterEach(async () => {
  await hub.stop();
});

const on = { portType: "state", valueType: "boolean@1" } as const;
const namesOf = (type: string) => other.get(`type/${type}:definition.names` as `${string}:definition`).catch(() => undefined) as Promise<unknown>;

/** Announces an object, and waits until F1 has it. */
async function announce(client: Client, id: string, type: Parameters<typeof defineType>[0]) {
  client.announce(id, { type: [type] });
  await settle(client);
}

test("a page has the names that the types say, for one and for several", async () => {
  await announce(plugin, "a", { name: "light@1", names: { one: "Lamp", several: "Lamps" } });
  await announce(plugin, "b", { name: "weather@1", names: { one: "Weather" } });
  await announce(plugin, "c", { name: "acme.heat-pump@1" });
  const names = typeNamesFrom(other);
  let changes = 0;
  names.onChange(() => changes++);
  expect(names.one("light@1")).toBe("Light");
  await until(() => changes > 0);
  expect([names.one("light@1"), names.several("light@1")]).toEqual(["Lamp", "Lamps"]);
  expect([names.one("weather@1"), names.several("weather@1")]).toEqual(["Weather", "Weather"]);
  expect([names.one("acme.heat-pump@1"), names.several("acme.heat-pump@1")]).toEqual(["Heat pump", "Heat pump"]);
});

test("a type without a name gets one from its ID, and a type that nobody has described too", () => {
  const names = typeNamesIn(() => undefined);
  expect(["dimmable-light@1", "acme.color-light@12", "acme.heatPump@1"].map(names.one)).toEqual(["Dimmable light", "Colour light", "Heat pump"]);
});

test("a name in code is shown as words", () => {
  expect(["connected-via", "room", "softwareVersion"].map(inWords)).toEqual(["Connected via", "Room", "Software version"]);
});

test("types to choose from are sorted by name, and two with the same name have their ID too", () => {
  const names = typeNamesIn((type) => (type === "light@1" ? { one: "Lamp", several: "Lamps" } : undefined));
  expect(names.choices(["light@1", "hue.bulb@1", "ikea.bulb@1", "light@1"])).toEqual([
    { value: "hue.bulb@1", name: "Bulb (hue.bulb@1)" },
    { value: "ikea.bulb@1", name: "Bulb (ikea.bulb@1)" },
    { value: "light@1", name: "Lamp" },
  ]);
  expect(names.choices(["light@1"], "several")).toEqual([{ value: "light@1", name: "Lamps" }]);
});

test("a shared type that is saved already can get a name and a better one, and keeps it when an older plugin comes back", async () => {
  await announce(plugin, "a", { name: "signal@1", outputs: { on } });
  expect(await namesOf("signal@1")).toBeUndefined();
  await announce(other, "b", { name: "signal@1", names: { one: "Sign", several: "Signs" }, outputs: { on } });
  expect(await namesOf("signal@1")).toEqual({ one: "Sign", several: "Signs" });
  await announce(other, "c", { name: "signal@1", names: { one: "Signal" }, outputs: { on } });
  expect(await namesOf("signal@1")).toEqual({ one: "Signal" });
  const older = await hub.connect("older");
  await announce(older, "d", { name: "signal@1", outputs: { on } });
  expect(await namesOf("signal@1")).toEqual({ one: "Signal" });
  expect(refused).toEqual([]);
});

test("the names of a type that belongs to a plugin are for that plugin to change", async () => {
  await announce(plugin, "a", { name: "acme.plug@1", names: { one: "Plug" } });
  await announce(other, "b", { name: "acme.plug@1", names: { one: "Outlet" } });
  expect(await namesOf("acme.plug@1")).toEqual({ one: "Plug" });
  await announce(plugin, "c", { name: "acme.plug@1", names: { one: "Smart plug", several: "Smart plugs" } });
  expect(await namesOf("acme.plug@1")).toEqual({ one: "Smart plug", several: "Smart plugs" });
  expect(refused).toEqual([]);
});

test("names that nobody can read are refused", async () => {
  for (const names of [{ one: " " }, { several: "Plugs" }, { one: "Plug", several: 2 }, "Plug"]) await announce(plugin, "a", { name: "acme.plug@1", names: names as never });
  expect(refused).toHaveLength(4);
  expect(refused[0]).toBe('invalid: The definition of "type/acme.plug@1" is refused: "names" must have a text for "one", and can have one for "several"');
});

test("the names are there after a restart", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-type-names-`);
  const saved = await startTestHub({ file: `${folder}/framework1.sqlite` });
  const client = await saved.connect("acme");
  client.announce("a", { type: [defineType({ name: "acme.plug@1", names: { one: "Plug", several: "Plugs" } })], persist: true });
  await settle(client);
  await saved.stop();
  const again = await startTestHub({ file: `${folder}/framework1.sqlite` });
  expect((await (await again.connect("page")).get("type/acme.plug@1:definition")) as unknown).toEqual({ names: { one: "Plug", several: "Plugs" } });
  await again.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
});
