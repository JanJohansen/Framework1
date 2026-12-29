import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startFakeTeamSpeak, type FakeTeamSpeak } from "./fake-teamspeak.ts";

let fake: FakeTeamSpeak;
let hub: TestHub;
let browser: Client;

beforeEach(async () => {
  fake = await startFakeTeamSpeak({ people: [{ id: 1, name: "Anna", channel: 1 }] });
  hub = await startTestHub({ plugins: ["teamspeak"] });
  browser = await hub.connect("browser-1");
});

afterEach(async () => {
  await fake.stop();
  await hub.stop();
});

/** Runs the plugin server as F1 does, with these settings. */
async function run(settings: Record<string, string | number>) {
  await hub.configure("teamspeak/connection", settings);
  const environment = { F1_ADDRESS: hub.url, F1_NAME: "teamspeak", F1_SECRET: "made-up" };
  const program = Bun.fileURLToPath(import.meta.resolve("@home/teamspeak/plugin-server"));
  return Bun.spawn([process.execPath, program], { cwd: import.meta.dir, env: environment, stdout: "pipe", stderr: "pipe" });
}

async function until(address: string, isRight: (data: unknown) => boolean) {
  const subscription = browser.subscribe(address);
  while (!isRight(subscription.data)) await Bun.sleep(1);
}

test("the plugin server runs as a program", async () => {
  const program = await run({ address: "127.0.0.1", queryPort: fake.port });
  await until("teamspeak/server:outputs.connected.value", (connected) => connected === true);
  expect(program.exitCode).toBeNull();
  program.kill();
  await program.exited;
  expect(await program.stderr.text()).toBe("");
});

test("the program says which setting is missing, and does not end, since a restart would not help", async () => {
  const program = await run({});
  await until("plugin/teamspeak:outputs.error.value", (error) => (error as string[] | undefined)?.[0]?.startsWith("The address of the TeamSpeak server is missing") ?? false);
  expect(await browser.get("teamspeak/server").catch(() => undefined)).toBeUndefined();
  expect(program.exitCode).toBeNull();
  program.kill();
  await program.exited;
});
