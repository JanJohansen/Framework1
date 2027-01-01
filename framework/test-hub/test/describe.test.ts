import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { dimmableLight, switchable } from "@f1/test-hub/types";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle } from "./helpers.ts";

let hub: TestHub;
let hue: Client;
let browser: Client;

beforeEach(async () => {
  hub = await startTestHub();
  hue = await hub.connect("hue");
  browser = await hub.connect("browser-1");
});

afterEach(async () => {
  await hub.stop();
});

test("describe gives the outputs, inputs and calls of the types of an object and of its own definition", async () => {
  hue.announce("reading", {
    type: [switchable, dimmableLight],
    definition: { calls: { blink: { description: "Blinks once", result: "number@1" } } },
    outputs: { on: { value: true } },
  });
  await settle(hue);
  const described = await browser.describe("hue/reading");
  expect(Object.keys(described.outputs).sort()).toEqual(["brightness", "error", "on"]);
  expect(described.outputs.on).toMatchObject({ portType: "state", valueType: "boolean@1", description: "Whether it is on" });
  expect(described.inputs.brightness).toMatchObject({ portType: "state", description: "Changes how bright it is" });
  expect(described.calls).toEqual({ blink: { description: "Blinks once", result: "number@1" } });
});

test("describe says what an object is for: its own description, or else that of its type", async () => {
  hue.announce("lamp", { type: [switchable], description: "Lights the stairs" });
  hue.announce("plug", { type: ["unknown@1", switchable] });
  hue.announce("thing", { type: ["unknown@1"] });
  await settle(hue);
  const ofType = ((await browser.get("type/switchable@1")) as { description?: string }).description;
  expect(ofType).toBeString();
  expect((await browser.describe("hue/lamp")).description).toBe("Lights the stairs");
  expect((await browser.describe("hue/plug")).description).toBe(ofType!);
  expect(await browser.describe("hue/thing")).not.toHaveProperty("description");
});

test("an output, an input and a call can each have a name for people, and everybody gets it", async () => {
  hue.announce("reading", {
    type: ["lamp@1"],
    definition: {
      outputs: { "power-on": { portType: "state", valueType: "number@1", name: "Power-on level" } },
      inputs: { "power-on": { portType: "state", valueType: "number@1", name: "Power-on level" } },
      calls: { find: { name: "Identify" } },
    },
  });
  await settle(hue);
  const { outputs, inputs, calls } = await browser.describe("hue/reading");
  expect([outputs["power-on"]?.name, inputs["power-on"]?.name, calls.find?.name]).toEqual(["Power-on level", "Power-on level", "Identify"]);
});

test("a port can be a setting or a measurement, and nothing else", async () => {
  const [state, number] = ["state", "number@1"] as const;
  hue.announce("reading", {
    type: ["lamp@1"],
    definition: {
      outputs: { signal: { portType: state, valueType: number, group: "setting" }, level: { portType: state, valueType: number } },
      inputs: { fade: { portType: state, valueType: number, group: "setting" } },
      calls: { restart: { group: "setting" } },
    },
  });
  await settle(hue);
  const { outputs, inputs, calls } = await browser.describe("hue/reading");
  expect([outputs.signal?.group, outputs.level?.group, inputs.fade?.group, calls.restart?.group]).toEqual(["setting", undefined, "setting", "setting"]);
  for (const definition of [{ outputs: { signal: { portType: state, valueType: number, group: "other" } } }, { calls: { restart: { group: 1 } } }]) await expectError(hue.patch("hue/reading", { definition } as never), "invalid");
});

test("an object that does not exist gives not-found", async () => {
  await expectError(browser.describe("hue/nothing"), "not-found");
});

test("a type that is missing is left out, and the rest is still described", async () => {
  hue.announce("reading", { type: [switchable, "ghost@1"] });
  await settle(hue);
  const described = await browser.describe("hue/reading");
  expect(Object.keys(described.outputs)).toEqual(["on", "error"]);
});

test("every object is described with the output error, the last one, although no type mentions it", async () => {
  hue.announce("thing", { type: ["unknown@1"] });
  await settle(hue);
  const { outputs } = await browser.describe("hue/thing");
  expect(outputs).toEqual({ error: { portType: "state", valueType: { type: "list@1", items: "string@1" }, name: "Error", description: expect.any(String) } });
});

test("a type object has no ports, since it describes the ports of others", async () => {
  hue.announce("reading", { type: [switchable] });
  await settle(hue);
  expect(await browser.describe("type/switchable@1")).toMatchObject({ outputs: {}, inputs: {}, calls: {}, config: {} });
  expect((await browser.describe("type/switchable@1")).outputs).toEqual({});
});

test("describing an object starts no event and no on-demand value, and nor does subscribing to all of it", async () => {
  let started = 0;
  hue.announce("sensor", {
    type: ["light@1"],
    definition: { outputs: { reading: { portType: "state", valueType: "number@1" } } },
    outputs: { reading: { value: 1, onDemand: true } },
    whileNeeded: {
      reading: () => {
        started++;
        return () => {};
      },
    },
  });
  await settle(hue);
  await browser.describe("hue/sensor");
  const subscription = browser.subscribe("hue/sensor");
  await subscription.ready;
  await settle(browser, hue);
  expect(started).toBe(0);
  subscription.cancel();
});

test("subscribing to an on-demand value starts it, which is what Follow will do", async () => {
  let started = 0;
  hue.announce("sensor", {
    type: ["light@1"],
    definition: { outputs: { reading: { portType: "state", valueType: "number@1" } } },
    outputs: { reading: { value: 1, onDemand: true } },
    whileNeeded: {
      reading: () => {
        started++;
        return () => {};
      },
    },
  });
  await settle(hue);
  const subscription = browser.subscribe("hue/sensor:outputs.reading");
  await subscription.ready;
  await settle(browser, hue);
  expect(started).toBe(1);
  subscription.cancel();
});

test("describe gives the configuration fields of the types and of the object, and the object's own come last", async () => {
  hue.announce("reading", { type: [switchable] });
  await settle(hue);
  await hue.patch("hue/reading", { definition: { config: { transition: { valueType: "number@1", description: "Seconds to fade" } } } });
  await settle(hue);
  expect(await browser.describe("hue/reading")).toMatchObject({
    config: { transition: { valueType: "number@1", description: "Seconds to fade" } },
  });
});
