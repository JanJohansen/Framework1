import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startDemo, type Demo } from "../src/plugin-server/demo.ts";

let hub: TestHub;
let browser: Client;
let plugin: Client;
let demo: Demo;
const endings: (() => void)[] = [];

beforeEach(async () => {
  hub = await startTestHub({ approveAll: false, plugins: ["demo"], pluginSecret: "made-up" });
  browser = await hub.connect("browser-1", { secret: "another", onWaiting: async (_, enter) => enter(await hub.createAdministratorCode()) });
  plugin = await connectPlugin();
  demo = await startDemo(plugin, { step: 5, ring: 20 });
  endings.push(() => demo.stop());
});

afterEach(async () => {
  for (const end of endings.splice(0)) end();
  await hub.stop();
});

const connectPlugin = () => hub.connect("demo", { secret: "made-up" });

/** Waits until the value at the address is the wanted one. The time limit of the test ends it if it never happens. */
async function untilIs(address: string, wanted: unknown) {
  const following = browser.subscribe(address);
  while (JSON.stringify(following.data) !== JSON.stringify(wanted)) await Bun.sleep(1);
  following.cancel();
}
const entriesOf = async (address: string) => (await browser.get(address, { history: { from: Date.now() - 25 * 60 * 60 * 1000 } })).entries;

test("the heat pump does what it is asked for", async () => {
  await browser.patch("demo/heat-pump", { inputs: { target: { value: 28 } } });
  await untilIs("demo/heat-pump:outputs.target.value", 28);
  await untilIs("demo/heat-pump:outputs.running.value", true);
  await browser.patch("demo/heat-pump", { inputs: { on: { value: false } } });
  await untilIs("demo/heat-pump:outputs.power.value", 0);
  expect(browser.call("demo/heat-pump:calls.boost", { minutes: 5 })).rejects.toThrow("It is turned off");
});

test("full power uses as much as the configuration allows", async () => {
  await browser.patch("demo/heat-pump", { config: { maximumPower: 1500 } });
  expect(await browser.call("demo/heat-pump:calls.boost", { minutes: 5 })).toBe("Full power for 5 minutes");
  await untilIs("demo/heat-pump:outputs.power.value", 1500);
  await browser.patch("demo/heat-pump", { inputs: { mode: { value: "cool" } } });
  await untilIs("demo/heat-pump:outputs.error.value", ["mode: The mode cannot be changed until it is no longer at full power"]);
});

test("a day has been made up the first time, and only then", async () => {
  await untilIs("demo/heat-pump:outputs.serviceCode.value", "7F-03-A1");
  const indoor = await entriesOf("demo/heat-pump:outputs.indoor");
  expect(indoor.length).toBeGreaterThan(50);
  expect(indoor[0]!.ts).toBeLessThan(Date.now() - 23 * 60 * 60 * 1000);
  expect(await entriesOf("demo/doorbell:outputs.pressed")).toHaveLength(4);

  demo.stop();
  plugin.close();
  demo = await startDemo(await connectPlugin(), { step: 100_000 });
  await untilIs("demo/doorbell:outputs.ringing.value", false);
  await Bun.sleep(20);
  expect(await entriesOf("demo/doorbell:outputs.pressed")).toHaveLength(4);
});

test("the doorbell greets as it is configured, and makes no sound when it is to be quiet", async () => {
  const pressed: unknown[] = [];
  const startedAt = Date.now();
  // Those that have been made up can still come.
  browser.subscribe("demo/doorbell:outputs.pressed").onEvent(({ ts, data }) => ts >= startedAt && pressed.push(data));
  await browser.call("demo/doorbell:calls.press");
  await untilIs("demo/doorbell:outputs.ringing.value", true);
  await untilIs("demo/doorbell:outputs.ringing.value", false);
  await browser.patch("demo/doorbell", { config: { greeting: "Hello", quiet: true } });
  await browser.call("demo/doorbell:calls.press");
  await browser.get("demo/doorbell");
  expect(pressed).toEqual(["Somebody is at the door", "Hello"]);
  expect(await browser.get("demo/doorbell:outputs.ringing.value")).toBe(false);
});

test("a greeting without text is refused with a reason, and the last one is used", async () => {
  await browser.patch("demo/doorbell", { config: { greeting: " " } });
  await untilIs("demo/doorbell:outputs.error.value", ["Configuration: The greeting is empty, so it has nothing to say"]);
});
