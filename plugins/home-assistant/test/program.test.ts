import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startFakeHomeAssistant, type FakeHomeAssistant } from "./fake-home-assistant.ts";
import { withDeviceForEachEntity } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

let home: FakeHomeAssistant;
let hub: TestHub;
/** The device of the lamp, which is the object that a program owns and that another program can take over. */
const device = "home-assistant/device/device-light-reading_lamp";

beforeEach(async () => {
  home = startFakeHomeAssistant(withDeviceForEachEntity({ entities: { "light.reading_lamp": { state: "on", attributes: {}, changed: 1700000000 } } }));
  hub = await startTestHub({ plugins: ["home-assistant"] });
});

afterEach(async () => {
  await home.stop();
  await hub.stop();
});

/** Runs the plugin server as F1 does. The folder has no `.env`, so nothing real can be reached. */
function run(settings: Record<string, string>) {
  const environment = { F1_ADDRESS: hub.url, F1_NAME: "home-assistant", F1_SECRET: "made-up", ...settings };
  const program = Bun.fileURLToPath(import.meta.resolve("@f1/home-assistant/plugin-server"));
  return Bun.spawn([process.execPath, program], { cwd: import.meta.dir, env: environment, stdout: "pipe", stderr: "pipe" });
}

/** Waits for the plugin to say something on its own object. */
async function untilPluginSays(browser: Client, start: string) {
  const error = browser.subscribe("plugin/home-assistant:outputs.error.value");
  await waitUntil(() => (error.data as string[] | undefined)?.[0]?.startsWith(start) ?? false);
}

test("the plugin server runs as a program, and goes on when Home Assistant is gone", async () => {
  const program = run({ HOME_ASSISTANT_ADDRESS: home.address, HOME_ASSISTANT_TOKEN: home.token });
  const browser = await hub.connect("browser-1");
  const devices = browser.subscribe({ type: "home-assistant.device@1" }, ["outputs"]);
  await waitUntil(() => devices.data?.[device]?.outputs["light-reading_lamp-on"]?.value === true);
  home.disconnect();
  await untilPluginSays(browser, "The connection to Home Assistant has ended");
  expect(program.exitCode).toBeNull();
  program.kill();
  await program.exited;
  expect(await program.stderr.text()).toBe("Home Assistant plugin: The connection to Home Assistant has ended\n");
});

test("the program says which setting is missing, and does not end, since a restart would not help", async () => {
  const program = run({ HOME_ASSISTANT_ADDRESS: home.address });
  await untilPluginSays(await hub.connect("browser-1"), "HOME_ASSISTANT_TOKEN is missing");
  expect(program.exitCode).toBeNull();
  program.kill();
  await program.exited;
  expect(await program.stderr.text()).toStartWith("Home Assistant plugin: HOME_ASSISTANT_TOKEN is missing");
});

test("the program ends when another one with the same name has taken over", async () => {
  const program = run({ HOME_ASSISTANT_ADDRESS: home.address, HOME_ASSISTANT_TOKEN: home.token });
  const browser = await hub.connect("browser-1");
  const lamp = browser.subscribe(`${device}:online`);
  await waitUntil(() => lamp.data === true);
  const second = await hub.connect("home-assistant");
  second.announce("device/device-light-reading_lamp", { type: ["home-assistant.device@1"] });
  expect(await program.exited).toBe(1);
  expect(await program.stderr.text()).toContain("has taken over");
});
