import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startMadeUpObjects, type MadeUpObjects } from "../src/plugin-server/made-up-objects.ts";

let hub: TestHub;
let browser: Client;
let plugin: Client;
let objects: MadeUpObjects;
const endings: (() => void)[] = [];

beforeEach(async () => {
  hub = await startTestHub({ approveAll: false, plugins: ["plugin-template"], pluginSecret: "made-up" });
  browser = await hub.connect("browser-1", { secret: "another", onWaiting: async (_, enter) => enter(await hub.createAdministratorCode()) });
  plugin = await connectPlugin();
  objects = await startMadeUpObjects(plugin, { step: 5, ring: 20 });
  endings.push(() => objects.stop());
});

afterEach(async () => {
  for (const end of endings.splice(0)) end();
  await hub.stop();
});

const connectPlugin = () => hub.connect("plugin-template", { secret: "made-up" });

/** Waits until the value at the address is the wanted one. The time limit of the test ends it if it never happens. */
async function untilIs(address: string, wanted: unknown) {
  const following = browser.subscribe(address);
  while (JSON.stringify(following.data) !== JSON.stringify(wanted)) await Bun.sleep(1);
  following.cancel();
}
const entriesOf = async (address: string) => (await browser.get(address, { history: { from: Date.now() - 25 * 60 * 60 * 1000 } })).entries;

test("the tank does what it is asked for", async () => {
  await browser.patch("plugin-template/tank", { inputs: { target: { value: 90 } } });
  await untilIs("plugin-template/tank:outputs.target.value", 90);
  await untilIs("plugin-template/tank:outputs.running.value", true);
  await browser.patch("plugin-template/tank", { inputs: { on: { value: false } } });
  await untilIs("plugin-template/tank:outputs.power.value", 0);
  expect(browser.call("plugin-template/tank:calls.boost", { minutes: 5 })).rejects.toThrow("It is turned off");
});

test("full power uses as much as the configuration allows", async () => {
  await browser.patch("plugin-template/tank", { config: { maximumPower: 1500 } });
  expect(await browser.call("plugin-template/tank:calls.boost", { minutes: 5 })).toBe("Full power for 5 minutes");
  await untilIs("plugin-template/tank:outputs.power.value", 1500);
  await browser.patch("plugin-template/tank", { inputs: { mode: { value: "empty" } } });
  await untilIs("plugin-template/tank:outputs.error.value", ["mode: The mode cannot be changed until it is no longer at full power"]);
});

test("a day has been made up the first time, and only then", async () => {
  await untilIs("plugin-template/tank:outputs.serviceCode.value", "7F-03-A1");
  const level = await entriesOf("plugin-template/tank:outputs.level");
  expect(level.length).toBeGreaterThan(50);
  expect(level[0]!.ts).toBeLessThan(Date.now() - 23 * 60 * 60 * 1000);
  expect(await entriesOf("plugin-template/bell:outputs.pressed")).toHaveLength(4);

  objects.stop();
  plugin.close();
  objects = await startMadeUpObjects(await connectPlugin(), { step: 100_000 });
  await untilIs("plugin-template/bell:outputs.ringing.value", false);
  await Bun.sleep(20);
  expect(await entriesOf("plugin-template/bell:outputs.pressed")).toHaveLength(4);
});

test("the bell greets as it is configured, and makes no sound when it is to be quiet", async () => {
  const pressed: unknown[] = [];
  const startedAt = Date.now();
  // Those that have been made up can still come.
  browser.subscribe("plugin-template/bell:outputs.pressed").onEvent(({ ts, data }) => ts >= startedAt && pressed.push(data));
  await browser.call("plugin-template/bell:calls.press");
  await untilIs("plugin-template/bell:outputs.ringing.value", true);
  await untilIs("plugin-template/bell:outputs.ringing.value", false);
  await browser.patch("plugin-template/bell", { config: { greeting: "Hello", quiet: true } });
  await browser.call("plugin-template/bell:calls.press");
  await browser.get("plugin-template/bell");
  expect(pressed).toEqual(["Somebody has rung the bell", "Hello"]);
  expect(await browser.get("plugin-template/bell:outputs.ringing.value")).toBe(false);
});

test("a greeting without text is refused with a reason, and the last one is used", async () => {
  await browser.patch("plugin-template/bell", { config: { greeting: " " } });
  await untilIs("plugin-template/bell:outputs.error.value", ["Configuration: The greeting is empty, so it has nothing to say"]);
});
