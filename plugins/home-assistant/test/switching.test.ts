import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { F1Error, type Client } from "@f1/sdk";
import type { FakeHome, FakeHomeAssistant } from "./fake-home-assistant.ts";
import { runPlugin, type FollowedObject, type RunningPlugin } from "./running-plugin.ts";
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

async function start(entities: FakeHome["entities"]) {
  running = await runPlugin({ entities });
  ({ browser, home } = running);
}

const changed = 1700000000;
const simple = { state: "off", attributes: { supported_color_modes: ["onoff"] }, changed };
const id = "home-assistant/light.reading_lamp";

const turn = (on: boolean) => browser.patch(id, { inputs: { on: { value: on } } });
const isOn = (value: boolean) => (object: FollowedObject["data"]) => object?.outputs.on?.value === value;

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
  const pages = [browser, second].map((client) => client.subscribe({ type: "light@1" }, ["outputs.on"]));
  await Promise.all(pages.map((page) => page.ready));
  const shown = () => pages.map((page) => page.data[id]?.outputs.on?.value);

  await turn(true);
  await expectCalls(1);
  expect(home.calls).toEqual([{ service: "light.turn_on", entityId: "light.reading_lamp" }]);
  expect(shown()).toEqual([false, false]);

  home.change("light.reading_lamp", { state: "on", changed: 1700000010 });
  await waitUntil(() => shown().every((on) => on === true));
  // At the wall.
  home.change("light.reading_lamp", { state: "off", changed: 1700000020 });
  await waitUntil(() => shown().every((on) => on === false));
  expect(home.calls).toHaveLength(1);

  await turn(true);
  await expectCalls(2);
  expect(shown()).toEqual([false, false]);
  home.change("light.reading_lamp", { state: "on", changed: 1700000030 });
  await waitUntil(() => shown().every((on) => on === true));
});

test("a lamp is turned on and off", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.follow("light.reading_lamp");
  await turn(true);
  await lamp.until(isOn(true));
  await turn(false);
  await lamp.until(isOn(false));
  expect(home.calls.map(({ service }) => service)).toEqual(["light.turn_on", "light.turn_off"]);
});

test("only lamps can be switched", async () => {
  await start({ "light.reading_lamp": simple, "switch.freezer": { state: "on", changed }, "sensor.outside": { state: "20", changed } });
  for (const entityId of ["switch.freezer", "sensor.outside"]) {
    const other = await running.read(entityId);
    expect(other).not.toHaveProperty("inputs");
    expect(await errorOf(browser.patch(other.id, { inputs: { on: { value: false } } }))).toBe("not-found");
  }
  // The type describes the input anyway, since others can have it.
  expect(await browser.get("type/switchable@1:definition.inputs.on")).toMatchObject({ portType: "state", valueType: "boolean@1" });
  await expectCalls(0);
});

test("nothing is changed unasked, whatever starts, restarts or connects again", async () => {
  await start({ "light.reading_lamp": simple });
  await expectCalls(0);
  expect(home.received).not.toContain("call_service");
  const lamp = await running.follow("light.reading_lamp");
  await turn(true);
  await lamp.until(isOn(true));
  home.change("light.reading_lamp", { state: "off", changed: Date.now() / 1000 });
  await lamp.until(isOn(false));
  expect(home.calls).toHaveLength(1);
  const count = (type: string) => home.received.filter((received) => received === type).length;

  home.disconnect();
  await waitUntil(() => count("get_config") === 2);
  await running.crash().start();
  expect(count("get_config")).toBe(3);
  home.disconnect();
  await waitUntil(() => count("get_config") === 4);
  await expectCalls(1);
  // What was asked for can still be seen, but it is not asked again.
  expect(await browser.get("home-assistant/light.reading_lamp:inputs.on.value")).toBe(true);
});

test("when Home Assistant refuses, the lamp says so without the token, until it works again", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.follow("light.reading_lamp");
  const error = () => lamp.data?.outputs.error?.value as string[];
  home.failWith(`The bridge refused ${home.token}`);
  await turn(true);
  await lamp.until(() => error().length > 0);
  expect(error()).toEqual(["on: Home Assistant refused a command. unknown_error: The bridge refused <token>"]);
  expect(lamp.data?.outputs.on?.value).toBe(false);

  home.failWith(undefined);
  await turn(true);
  await lamp.until((object) => isOn(true)(object) && error().length === 0);
});

test("the text about a refused command disappears when the lamp is switched at the wall", async () => {
  await start({ "light.reading_lamp": simple });
  const lamp = await running.follow("light.reading_lamp");
  home.failWith("The bridge refused");
  await turn(true);
  await lamp.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  home.change("light.reading_lamp", { state: "on", changed: 1700000010 });
  await lamp.until((object) => isOn(true)(object) && (object?.outputs.error?.value as string[]).length === 0);
});
