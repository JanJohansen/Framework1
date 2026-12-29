import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { holdTimers, type HeldTimers } from "@f1/test-hub";
import type { FakeEntity, FakeHomeAssistant } from "./fake-home-assistant.ts";
import { deviceIdFor, runPlugin, withDeviceForEachEntity, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

let running: RunningPlugin;
let browser: Client;
let home: FakeHomeAssistant;
/** The time in which what is asked of a lamp becomes one command. */
let collecting: HeldTimers;

const lampId = "light.mirror";
const device = `home-assistant/device/${deviceIdFor(lampId)}` as const;
const canFade = 32;
const lamp: FakeEntity = { state: "off", attributes: { supported_color_modes: ["color_temp", "hs"], supported_features: canFade }, changed: 1700000000 };

beforeEach(async () => {
  collecting = holdTimers(10);
  running = await runPlugin(withDeviceForEachEntity({ entities: { [lampId]: lamp } }));
  ({ browser, home } = running);
});

afterEach(async () => {
  collecting.release();
  await running.stop();
});

/** Asks for one thing after another, each in a message of its own, and is finished when the plugin has them. */
async function ask(...asked: Record<string, unknown>[]) {
  for (const inputs of asked) await browser.patch(device, { inputs: Object.fromEntries(Object.entries(inputs).map(([input, value]) => [input, { value }])) });
  await running.f1.get("nobody/nothing").catch(() => {});
}

const sent = () => home.calls.map(({ service, data }) => [service, data]);

/** Lets the time pass, and waits until this many commands have arrived in all. */
async function sentAfterwards(count: number) {
  collecting.pass();
  await waitUntil(() => home.calls.length >= count);
  return sent();
}

test("on and brightness that come through two links are one command", async () => {
  const flow = await running.hub.connect("maker");
  const controller = flow.announce("controller", { type: ["device@1"], outputs: { on: { value: false }, brightness: { value: 1 } } });
  for (const port of ["on", "brightness"]) flow.announce(`link-${port}`, { type: ["link@1"], from: `maker/controller:outputs.${port}`, to: `${device}:inputs.${port}` });
  await waitUntil(() => collecting.waiting > 0);
  await flow.get("nobody/nothing").catch(() => {});
  await ask();
  await sentAfterwards(1);
  home.calls.length = 0;

  controller.patch({ outputs: { on: { value: true }, brightness: { value: 100 } } });
  await flow.get("nobody/nothing").catch(() => {});
  await waitUntil(async () => (await browser.get(`${device}:inputs.brightness.value`)) === 100);
  await ask();
  expect(sent()).toEqual([]);
  expect(await sentAfterwards(1)).toEqual([["light.turn_on", { brightness: 255 }]]);
  await ask();
  expect(collecting.waiting).toBe(0);
});

test("off wins over what comes together with it, in any order", async () => {
  await ask({ on: false }, { brightness: 50 }, { colorTemperature: 3000 });
  expect(await sentAfterwards(1)).toEqual([["light.turn_off", undefined]]);
  await ask({ brightness: 50 }, { on: false });
  expect((await sentAfterwards(2)).slice(1)).toEqual([["light.turn_off", undefined]]);
});

test("a brightness of 0 turns the lamp off, also together with on", async () => {
  await ask({ brightness: 0 }, { on: true });
  expect(await sentAfterwards(1)).toEqual([["light.turn_on", { brightness: 0 }]]);
});

test("only the latest of colour and colour temperature is sent", async () => {
  await ask({ color: { red: 255, green: 0, blue: 0 } }, { colorTemperature: 3000 }, { brightness: 100 });
  expect(await sentAfterwards(1)).toEqual([["light.turn_on", { brightness: 255, color_temp_kelvin: 3000 }]]);
  await ask({ colorTemperature: 2700 }, { color: { red: 0, green: 0, blue: 255 } });
  expect((await sentAfterwards(2)).slice(1)).toEqual([["light.turn_on", { rgb_color: [0, 0, 255] }]]);
});

test("what is asked while Home Assistant works is one command afterwards, and the latest decides", async () => {
  home.holdAnswers();
  await ask({ on: true });
  await sentAfterwards(1);
  // Neither of these is at the same time as the one before it.
  for (const inputs of [{ on: false }, { brightness: 50 }, { colorTemperature: 3000 }]) {
    await ask(inputs);
    collecting.pass();
  }
  await ask();
  expect(sent()).toHaveLength(1);
  home.giveAnswers();
  await waitUntil(() => home.calls.length >= 2);
  await ask();
  expect(sent()).toEqual([["light.turn_on", undefined], ["light.turn_on", { brightness: 128, color_temp_kelvin: 3000 }]]);
});

test("a refused command is an error of each input that was in it, and the next one works", async () => {
  const shown = await running.followPorts(lampId);
  const errors = () => (shown.data?.outputs.error?.value ?? []) as string[];
  home.failWith("The bridge refused");
  await ask({ on: true }, { brightness: 100 });
  await sentAfterwards(1);
  await shown.until(() => errors().length === 2);
  expect(errors().map((error) => error.split(":")[0]).sort()).toEqual(["brightness", "on"]);
  home.failWith(undefined);
  await ask({ on: true }, { brightness: 100 });
  await sentAfterwards(2);
  await shown.until(() => errors().length === 0);
});

test("the transition time sends nothing by itself, and is in the commands that follow, also after a restart", async () => {
  const shown = await running.followPorts(lampId);
  await ask({ transition: 2.5 });
  await shown.until((object) => object?.outputs.transition?.value === 2.5);
  expect(collecting.waiting).toBe(0);
  await ask({ on: true }, { brightness: 100 });
  expect(await sentAfterwards(1)).toEqual([["light.turn_on", { brightness: 255, transition: 2.5 }]]);
  // The new state of the lamp says nothing about the time, which stays.
  await shown.until((object) => object?.outputs.on?.value === true);
  await ask({ on: false });
  expect((await sentAfterwards(2)).slice(1)).toEqual([["light.turn_off", { transition: 2.5 }]]);

  await running.crash().start();
  await shown.until((object) => object?.outputs.transition?.value === 2.5);
  await ask({ on: true }, { transition: 0 });
  expect((await sentAfterwards(3)).slice(2)).toEqual([["light.turn_on", { transition: 0 }]]);
});

test("only a lamp that can fade has a transition time", async () => {
  expect((await running.describePorts(lampId)).inputs.transition).toMatchObject({ name: "Transition time", valueType: { type: "number@1", min: 0, unit: "s" } });
  home.change(lampId, { attributes: { supported_features: 0 }, updated: 1700000010 });
  const shown = await running.followPorts(lampId);
  await shown.until((object) => object?.inputs?.transition === undefined);
});
