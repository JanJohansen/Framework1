import { afterEach, beforeEach, expect, test } from "bun:test";
import { connect, defineType, defineValueType, type Client, type ObjectDefinition, type ValueTypeReference } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { settle } from "./helpers.ts";
import { startRelay } from "./relay.ts";

const dimmer = defineType({
  name: "dimmer@1",
  inputs: {
    on: { portType: "state", valueType: "boolean@1" },
    level: { portType: "state", valueType: { type: "number@1", min: 0, max: 100 } },
  },
  outputs: {
    on: { portType: "state", valueType: "boolean@1" },
    level: { portType: "state", valueType: "number@1" },
  },
});

let hub: TestHub;
let plugin: Client;
let browser: Client;
let asked: unknown[];
/** What the functions throw as long as it is there. */
let failure: Error | undefined;

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("hue");
  browser = await hub.connect("browser-1");
  asked = [];
  failure = undefined;
});

afterEach(async () => {
  await hub.stop();
});

async function until(condition: () => boolean): Promise<void> {
  while (!condition()) await Bun.sleep(1);
}

function carryOut(value: unknown) {
  asked.push(value);
  if (failure) throw failure;
}

const announceLamp = (client = plugin, more: object = {}) => {
  return client.announce("lamp", { type: [dimmer], outputs: { on: { value: false } }, onInput: { on: carryOut, level: async (value) => carryOut(value) }, ...more });
};

/** Sets an input, and returns what the object then says is wrong. */
async function errorsAfter(input: string, value: unknown, id = "hue/lamp") {
  await browser.patch(id, { inputs: { [input]: { value } } });
  await settle(plugin, plugin);
  return errors(id);
}

const errors = (id = "hue/lamp") => browser.get(`${id}:outputs.error.value`);

test("an error from the function is shown on the object, with the name of the input first", async () => {
  announceLamp();
  await settle(plugin);
  failure = new Error("The bridge does not answer");
  expect(await errorsAfter("on", true)).toEqual(["on: The bridge does not answer"]);
  // The other one returns a promise. Each input has its own text.
  failure = new Error("Too hot");
  expect(await errorsAfter("level", 5)).toEqual(["on: The bridge does not answer", "level: Too hot"]);
  expect(asked).toEqual([true, 5]);
});

test("the text is removed when a later value succeeds", async () => {
  announceLamp();
  await settle(plugin);
  failure = new Error("Busy");
  await errorsAfter("on", true);
  expect(await errorsAfter("level", 5)).toEqual(["on: Busy", "level: Busy"]);
  failure = undefined;
  expect(await errorsAfter("on", true)).toEqual(["level: Busy"]);
  expect(await errorsAfter("level", 5)).toEqual([]);
});

test("the text is removed when the output with the same name gets a new value", async () => {
  const lamp = announceLamp();
  await settle(plugin);
  failure = new Error("Busy");
  await errorsAfter("on", true);
  await errorsAfter("level", 5);
  // Not new, since the lamp was off already.
  lamp.patch({ outputs: { on: { value: false } } });
  await settle(plugin);
  expect(await errors()).toEqual(["on: Busy", "level: Busy"]);
  lamp.patch({ outputs: { on: { value: true } } });
  await settle(plugin);
  expect(await errors()).toEqual(["level: Busy"]);
});

test("the text is removed together with its input", async () => {
  const lamp = announceLamp();
  await settle(plugin);
  failure = new Error("Busy");
  await errorsAfter("on", true);
  lamp.patch({ inputs: { on: null } });
  await settle(plugin);
  expect(await errors()).toEqual([]);
});

test("a function that fails after its input has been removed changes nothing", async () => {
  const finished = Promise.withResolvers<void>();
  const lamp = plugin.announce("lamp", { type: [dimmer], onInput: { on: () => finished.promise } });
  await settle(plugin);
  await browser.patch("hue/lamp", { inputs: { on: { value: true } } });
  await settle(plugin);
  lamp.patch({ inputs: { on: null } });
  finished.reject(new Error("Too late"));
  await settle(plugin, plugin);
  expect(await errors()).toEqual([]);
});

test("a function that fails after its object has been removed changes nothing", async () => {
  const finished = Promise.withResolvers<void>();
  const refused: unknown[] = [];
  plugin.onError((error) => refused.push(error));
  const lamp = plugin.announce("lamp", { type: [dimmer], onInput: { on: () => finished.promise } });
  await settle(plugin);
  await browser.patch("hue/lamp", { inputs: { on: { value: true } } });
  await settle(plugin);
  lamp.remove();
  finished.reject(new Error("Too late"));
  await settle(plugin, plugin);
  expect(refused).toEqual([]);
});

test("the texts of the author are kept apart, and both are shown", async () => {
  const lamp = announceLamp();
  lamp.patch({ outputs: { error: { value: ["The battery is low"] } } });
  await settle(plugin);
  failure = new Error("Busy");
  expect(await errorsAfter("on", true)).toEqual(["The battery is low", "on: Busy"]);
  lamp.patch({ outputs: { error: { value: ["The battery is empty"] } } });
  await settle(plugin);
  expect(await errors()).toEqual(["The battery is empty", "on: Busy"]);
  failure = undefined;
  expect(await errorsAfter("on", true)).toEqual(["The battery is empty"]);
  // The clock of the author does not decide which text is the latest, since both write to the same output.
  lamp.patch({ outputs: { error: { value: [], ts: 1700000000000 } } });
  await settle(plugin);
  expect(await errors()).toEqual([]);
});

test("a text stays when the object is announced again, and when the connection is back", async () => {
  const relay = await startRelay(hub.url);
  const sonos = await connect({ url: relay.url, name: "sonos" });
  announceLamp(sonos);
  await settle(sonos);
  failure = new Error("Busy");
  await browser.patch("sonos/lamp", { inputs: { on: { value: true } } });
  await settle(sonos, sonos);
  announceLamp(sonos, { outputs: { on: { value: false }, error: { value: ["The battery is low"] } } });
  await settle(sonos);
  expect(await errors("sonos/lamp")).toEqual(["The battery is low", "on: Busy"]);

  relay.disconnect();
  await until(() => sonos.connection === "connecting");
  await until(() => sonos.connection === "connected");
  await settle(sonos);
  expect(await errors("sonos/lamp")).toEqual(["The battery is low", "on: Busy"]);
  sonos.close();
  await relay.stop();
});

test("a value that does not fit is refused before the function runs", async () => {
  announceLamp();
  await settle(plugin);
  expect(await errorsAfter("level", 150)).toEqual(["level: 150 is above the highest value, 100"]);
  expect(await errorsAfter("level", "bright")).toEqual(['level: "bright" is not a number']);
  expect(await errorsAfter("on", "yes")).toEqual(['level: "bright" is not a number', 'on: "yes" is not true or false']);
  expect(asked).toEqual([]);
  expect(await errorsAfter("level", 100)).toEqual(['on: "yes" is not true or false']);
  expect(asked).toEqual([100]);
});

test("each value type is checked: its form, its limits and its choices", async () => {
  const temperature = defineValueType({ name: "climate.temperature@1", valueType: { type: "number@1", min: 5, max: 30 } });
  const color = { type: "record@1", fields: { red: { type: "number@1", max: 255 }, name: "string@1" } } as const;
  const examples: [valueType: ValueTypeReference, fits: unknown[], refused: [value: unknown, problem: string][]][] = [
    ["number@1", [0, -1.5], [[true, "true is not a number"]]],
    [temperature, [5, 30], [[4, "4 is below the lowest value, 5"]]],
    [{ type: "string@1", maxLength: 3 }, ["", "abc"], [["abcd", "it has 4 characters, and at most 3 are allowed"], [5, "5 is not a text"]]],
    [{ type: "enum@1", choices: [{ value: "auto" }, { value: "manual" }] }, ["auto"], [["off", '"off" is not one of the choices: auto, manual']]],
    [{ type: "date@1", min: "2026-01-01" }, ["2026-12-23"], [["2025-12-31", '"2025-12-31" is below the lowest value, 2026-01-01'], ["2026-02-30", '"2026-02-30" is not a date'], ["today", '"today" is not a date']]],
    [{ type: "time@1", min: "07:00:00", max: "14:30" }, ["07:00", "14:30:00", "08:15:30"], [["14:30:01", '"14:30:01" is above the highest value, 14:30'], ["25:00", '"25:00" is not a time']]],
    ["date-time@1", [1700000000000], [["2026-12-23", '"2026-12-23" is not a point in time in milliseconds']]],
    [{ type: "duration@1", max: 1000 }, [500], [[1001, "1001 is above the highest value, 1000"], ["1 s", '"1 s" is not a number of milliseconds']]],
    [{ type: "list@1", items: temperature, maxItems: 2 }, [[], [5, 6]], [[[5, 6, 7], "it has 3 items, and at most 2 are allowed"], [[5, 40], "item 2: 40 is above the highest value, 30"], [5, "5 is not a list"]]],
    [color, [{ red: 1, name: "a" }, { red: 1, name: "a", more: true }], [[{ red: 1 }, '"name" is missing'], [{ red: 300, name: "a" }, "red: 300 is above the highest value, 255"], [5, "5 is not an object with fields"]]],
    ["json@1", [5, "text", { a: [1] }], []],
    // Nobody here knows what it is.
    ["other.thing@1", [5, "text"], []],
  ];
  for (const [index, [valueType, fits, refused]] of examples.entries()) {
    const id = `object-${index}`;
    const definition: ObjectDefinition = { inputs: { it: { portType: "state", valueType } } };
    const announce = () => plugin.announce(id, { type: ["test@1"], definition, onInput: { it: (value: unknown) => carryOut(value) } });
    announce();
    await settle(plugin);
    asked = [];
    for (const value of fits) expect(await errorsAfter("it", value, `hue/${id}`)).toEqual([]);
    expect(asked).toHaveLength(fits.length);
    for (const [value, problem] of refused) {
      // A patch adds to a value that is a record, so the one before has to be taken away.
      plugin.announce(id, { type: ["test@1"] });
      announce();
      await settle(plugin);
      expect(await errorsAfter("it", value, `hue/${id}`)).toEqual([`it: ${problem}`]);
      expect(asked).toHaveLength(fits.length);
    }
  }
});

test("when an object gets another type, its values are checked against that", async () => {
  const lamp = plugin.announce("lamp", { type: ["other@1"], onInput: { level: (value: unknown) => carryOut(value) } });
  await settle(plugin);
  expect(await errorsAfter("level", 150)).toEqual([]);
  lamp.patch({ type: [dimmer] });
  await settle(plugin);
  expect(await errorsAfter("level", 150)).toEqual(["level: 150 is above the highest value, 100"]);
});
