import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { F1Error, type Client, type LiveObject } from "@f1/sdk";
import { portName } from "../src/plugin-server/entity-ports.ts";
import type { PluginTimes } from "../src/plugin-server/plugin-server.ts";
import type { FakeHome, FakeHomeAssistant } from "./fake-home-assistant.ts";
import { deviceIdFor, runPlugin, withDeviceForEachEntity, type FollowedObject, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

let running: RunningPlugin;
let browser: Client;
let home: FakeHomeAssistant;
let written: Mock<typeof console.error>;

beforeEach(() => {
  // The plugin also says in the console that it has no connection.
  written = spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  await running.stop();
  written.mockRestore();
});

async function start(entities: FakeHome["entities"], times?: Partial<PluginTimes>) {
  running = await runPlugin(withDeviceForEachEntity({ entities }), times);
  ({ browser, home } = running);
}

const changed = 1700000000;
const simple = { state: "off", attributes: { supported_color_modes: ["onoff"] }, changed };
const deviceOfLamp = `home-assistant/device/${deviceIdFor("light.reading_lamp")}`;
const on = portName("light.reading_lamp", "on");
const brightness = portName("light.reading_lamp", "brightness");

const turn = (value: boolean) => browser.patch(deviceOfLamp, { inputs: { [on]: { value } } });
const isOn = (value: boolean) => (object: FollowedObject["data"]) => object?.outputs[on]?.value === value;

/** Waits until this many commands have arrived, and a little longer to see that there are no more. */
async function expectCalls(count: number) {
  await waitUntil(() => home.calls.length >= count);
  await running.f1.get("nobody/nothing").catch(() => {});
  await Bun.sleep(10);
  expect(home.calls).toHaveLength(count);
}

async function errorOf(failing: Promise<unknown>): Promise<string | undefined> {
  return failing.then(
    () => undefined,
    (error: unknown) => (error instanceof F1Error ? error.code : String(error)),
  );
}

test("the complete example: one command for each request, and both browsers show what the lamp reports", async () => {
  await start({ "light.reading_lamp": simple });
  home.holdLamps();
  const second = await running.hub.connect("browser-2");
  const pages = [browser, second].map((client) => client.subscribe({ type: "home-assistant.device@1" }, ["outputs"]));
  await Promise.all(pages.map((page) => page.ready));
  const shown = () => pages.map((page) => page.data?.[deviceOfLamp]?.outputs[on]?.value);

  await turn(true);
  await expectCalls(1);
  expect(home.calls).toEqual([{ service: "light.turn_on", entityId: "light.reading_lamp" }]);
  expect(shown()).toEqual([false, false]);

  home.change("light.reading_lamp", { state: "on", changed: 1700000010 });
  await waitUntil(() => shown().every((value) => value === true));
  // At the wall.
  home.change("light.reading_lamp", { state: "off", changed: 1700000020 });
  await waitUntil(() => shown().every((value) => value === false));
  expect(home.calls).toHaveLength(1);

  await turn(true);
  await expectCalls(2);
  expect(shown()).toEqual([false, false]);
  home.change("light.reading_lamp", { state: "on", changed: 1700000030 });
  await waitUntil(() => shown().every((value) => value === true));
});

test("a lamp is turned on and off", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.followPorts("light.reading_lamp");
  await turn(true);
  await lamp.until(isOn(true));
  await turn(false);
  await lamp.until(isOn(false));
  expect(home.calls.map(({ service }) => service)).toEqual(["light.turn_on", "light.turn_off"]);
});

test("what can only be read, and the domains that are not built yet, cannot be set", async () => {
  await start({ "light.reading_lamp": simple, "fan.ceiling": { state: "on", changed }, "sensor.outside": { state: "20", changed } });
  for (const entityId of ["fan.ceiling", "sensor.outside"]) {
    const other = await running.readPorts(entityId);
    expect(Object.keys(other.inputs ?? {})).toEqual([]);
    expect(await errorOf(browser.patch(other.id, { inputs: { [portName(entityId, "on")]: { value: false } } }))).toBe("not-found");
  }
  // The input of the lamp is described by its device, next to the lamp's other ports.
  expect((await running.readPorts("light.reading_lamp")).definition?.inputs?.[on]).toMatchObject({ portType: "state", valueType: "boolean@1" });
  await expectCalls(0);
});

test("nothing is changed unasked, whatever starts, restarts or connects again", async () => {
  await start({ "light.reading_lamp": simple });
  await expectCalls(0);
  expect(home.received).not.toContain("call_service");
  const lamp = await running.followPorts("light.reading_lamp");
  await turn(true);
  await lamp.until(isOn(true));
  home.change("light.reading_lamp", { state: "off", changed: Date.now() / 1000 });
  await lamp.until(isOn(false));
  expect(home.calls).toHaveLength(1);
  const count = (type: string) => home.received.filter((received) => received === type).length;

  await running.crash().start();
  expect(count("get_config")).toBe(2);
  await expectCalls(1);
  // What was asked for can still be seen, but it is not asked again.
  expect(await browser.get(`${deviceOfLamp}:inputs.${on}.value`)).toBe(true);
  home.disconnect();
  await waitUntil(() => count("get_config") === 3);
  await running.crash().start();
  home.disconnect();
  await waitUntil(() => count("get_config") === 5);
  await expectCalls(1);
});

test("when Home Assistant refuses, the lamp says so without the token, until it works again", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.followPorts("light.reading_lamp");
  const error = () => lamp.data?.outputs.error?.value as string[];
  home.failWith(`The bridge refused ${home.token}`);
  await turn(true);
  await lamp.until(() => error().length > 0);
  expect(error()).toEqual([`${on}: Home Assistant refused a command. unknown_error: The bridge refused <token>`]);
  expect(lamp.data?.outputs[on]?.value).toBe(false);

  home.failWith(undefined);
  await turn(true);
  await lamp.until((object) => isOn(true)(object) && error().length === 0);
});

test("the text about a refused command disappears when the lamp is switched at the wall", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.followPorts("light.reading_lamp");
  home.failWith("The bridge refused");
  await turn(true);
  await lamp.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  home.change("light.reading_lamp", { state: "on", changed: 1700000010 });
  await lamp.until((object) => isOn(true)(object) && (object?.outputs.error?.value as string[]).length === 0);
});

const dimmable = { state: "off", attributes: { supported_color_modes: ["brightness"] }, changed };
const dim = (value: number) => browser.patch(deviceOfLamp, { inputs: { [brightness]: { value } } });

test("the brightness goes from 0 to 100 % into 0 to 255, turns the lamp on, and 0 turns it off", async () => {
  await start({ "light.reading_lamp": dimmable });
  const lamp = await running.followPorts("light.reading_lamp");
  for (const [percent, sent] of [[100, 255], [50.2, 128], [40, 102], [0.1, 1], [0, 0]] as const) {
    await dim(percent);
    await waitUntil(() => home.calls.at(-1)?.data?.brightness === sent);
    await lamp.until(isOn(sent > 0));
  }
  expect(new Set(home.calls.map(({ service }) => service))).toEqual(new Set(["light.turn_on"]));
  expect(home.calls).toHaveLength(5);

  await dim(40);
  await lamp.until((object) => object?.outputs[brightness]?.value === 40);
  await dim(140);
  await lamp.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  expect(lamp.data?.outputs.error?.value).toEqual([`${brightness}: 140 is above the highest value, 100`]);
  await expectCalls(6);
});

test("only a lamp that can be dimmed has the input for it, also when that changes", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.followPorts("light.reading_lamp");
  expect(lamp.data?.inputs).toEqual({ [on]: {} });
  expect(await errorOf(dim(40))).toBe("not-found");
  home.change("light.reading_lamp", { attributes: dimmable.attributes, updated: 1700000010 });
  await lamp.until((object) => object?.inputs?.[brightness] !== undefined);
  await dim(40);
  await expectCalls(1);
  const device = (await browser.get(deviceOfLamp)) as LiveObject;
  expect(device.definition?.inputs?.[brightness]?.valueType).toMatchObject({ type: "number@1", min: 0, max: 100, unit: "%" });
});

const hasInputs = (...names: string[]) => (object: FollowedObject["data"]) => Bun.deepEquals(Object.keys(object?.inputs ?? {}), names);

test("a lamp that Home Assistant has no contact with cannot be switched until the contact returns", async () => {
  await start({ "light.reading_lamp": dimmable, "light.unplugged": { ...dimmable, state: "unavailable" } });
  const lamp = await running.followPorts("light.reading_lamp");
  const unplugged = await running.followPorts("light.unplugged");
  expect(lamp.data?.inputs).toEqual({ [on]: {}, [brightness]: {} });
  expect(unplugged.data?.inputs ?? {}).toEqual({});

  home.change("light.reading_lamp", { state: "unavailable", changed: 1700000010 });
  await lamp.until(hasInputs());
  expect(await errorOf(turn(true))).toBe("not-found");
  expect(await errorOf(dim(40))).toBe("not-found");
  await expectCalls(0);

  home.change("light.reading_lamp", { state: "off", changed: 1700000020 });
  await lamp.until(hasInputs(on, brightness));
  home.change("light.unplugged", { state: "off", changed: 1700000020 });
  await unplugged.until(hasInputs(portName("light.unplugged", "on"), portName("light.unplugged", "brightness")));
  await turn(true);
  await lamp.until(isOn(true));
  await expectCalls(1);
});

test("without a connection to Home Assistant, no lamp can be switched, and nothing is asked again when it returns", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.followPorts("light.reading_lamp");
  await turn(true);
  await lamp.until(isOn(true));
  home.goDown();
  await lamp.until(hasInputs());
  expect(await errorOf(turn(false))).toBe("not-found");
  home.comeBack();
  await lamp.until(hasInputs(on));
  expect(lamp.data?.outputs.error?.value).toEqual([]);
  await expectCalls(1);
});

test("a lamp that is missing after a restart of Home Assistant cannot be switched until it appears", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.followPorts("light.reading_lamp");
  home.goDown();
  home.comeBack({});
  await lamp.until((object) => (object?.outputs.error?.value as string[])[0] === `${on}: Home Assistant has no contact with it`);
  expect(lamp.data?.inputs).toEqual({});
  home.add("light.reading_lamp", simple);
  await lamp.until(hasInputs(on));
});

test("when Home Assistant does not answer a command in time, the lamp says so", async () => {
  await start({ "light.reading_lamp": simple }, { answerWithin: 50 });
  const lamp = await running.followPorts("light.reading_lamp");
  home.freeze();
  await turn(true);
  await lamp.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  expect(lamp.data?.outputs.error?.value).toEqual([`${on}: Home Assistant did not answer`]);
  // The connection may still be there, so the lamp can be tried again.
  expect(Object.keys(lamp.data?.inputs ?? {})).toEqual([on]);
});

test("a command that is under way when the connection is lost leaves no message behind", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.followPorts("light.reading_lamp");
  home.freeze();
  await turn(true);
  await waitUntil(() => home.calls.length === 1);
  home.goDown();
  await lamp.until(hasInputs());
  await lamp.until((object) => Bun.deepEquals(object?.outputs.error?.value, ["No connection to Home Assistant"]));
});

test("while the plugin is gone, a request fails at once, and it is forgotten when the plugin returns", async () => {
  await start({ "light.reading_lamp": simple });
  const stopped = running.crash();
  await waitUntil(() => running.f1.connection === "closed");
  while ((await browser.get("client/home-assistant:outputs.connections.value")) !== 0) await Bun.sleep(1);
  // The lamp still looks online for a moment, so that a quick restart is not visible.
  expect(await browser.get(`${deviceOfLamp}:online`)).toBe(true);
  expect(await errorOf(turn(true))).toBe("offline");
  await stopped.start();
  await expectCalls(0);
  expect((await running.readPorts("light.reading_lamp")).inputs).toEqual({ [on]: {} });
});
