import { afterEach, beforeEach, expect, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startFakeHomeAssistant, type FakeHomeAssistant } from "./fake-home-assistant.ts";
import { waitUntil } from "./wait-until.ts";

let home: FakeHomeAssistant;
let hub: TestHub;

beforeEach(async () => {
  home = startFakeHomeAssistant({ entities: { "light.reading_lamp": { state: "on", attributes: {}, changed: 1700000000 } } });
  hub = await startTestHub();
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

test("the plugin server runs as a program, and ends when Home Assistant is gone", async () => {
  const program = run({ HOME_ASSISTANT_ADDRESS: home.address, HOME_ASSISTANT_TOKEN: home.token });
  const browser = await hub.connect("browser-1");
  const lamps = browser.subscribe({ type: "light@1" }, ["outputs.on"]);
  await waitUntil(() => lamps.data["home-assistant/light.reading_lamp"]?.outputs.on?.value === true);
  home.disconnect();
  expect(await program.exited).toBe(1);
  expect(await program.stderr.text()).toBe("Home Assistant plugin: The connection to Home Assistant has ended\n");
});

test("the program says which setting is missing", async () => {
  const program = run({ HOME_ASSISTANT_ADDRESS: home.address });
  expect(await program.exited).toBe(1);
  expect(await program.stderr.text()).toStartWith("Home Assistant plugin: HOME_ASSISTANT_TOKEN is missing");
});

test("the program ends when another one with the same name has taken over", async () => {
  const program = run({ HOME_ASSISTANT_ADDRESS: home.address, HOME_ASSISTANT_TOKEN: home.token });
  const browser = await hub.connect("browser-1");
  const lamp = browser.subscribe("home-assistant/light.reading_lamp:online");
  await waitUntil(() => lamp.data === true);
  const second = await hub.connect("home-assistant");
  second.announce("light.reading_lamp", { type: ["light@1"] });
  expect(await program.exited).toBe(1);
  expect(await program.stderr.text()).toContain("has taken over");
});
