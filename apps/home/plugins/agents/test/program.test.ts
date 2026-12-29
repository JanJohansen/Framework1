import { expect, test } from "bun:test";
import { startTestHub } from "@f1/test-hub";
import { freePort, send, until } from "./running-agents.ts";

test("the plugin server runs as a program, and answers by a name in F1_NAMES", async () => {
  const hub = await startTestHub({ plugins: ["agents"] });
  const port = freePort();
  await hub.configure("agents/agents", { port });
  const environment = { F1_ADDRESS: hub.url, F1_NAME: "agents", F1_SECRET: "made-up", F1_NAMES: "f1.home.arpa, tablet.home.arpa" };
  const program = Bun.spawn([process.execPath, Bun.fileURLToPath(import.meta.resolve("@home/agents/plugin-server"))], { cwd: import.meta.dir, env: environment, stdout: "pipe", stderr: "pipe" });
  const browser = await hub.connect("browser-1");
  await until(async () => (await browser.get("agents/agents:outputs.port.value").catch(() => undefined)) === port);
  const statusFor = async (host: string) => (await send(`http://127.0.0.1:${port}/mcp`, "tools/list", {}, { host })).status;
  // Refused for the key, and not for the name.
  expect(await statusFor("tablet.home.arpa")).toBe(401);
  expect(await statusFor("other.home.arpa")).toBe(403);
  expect(program.exitCode).toBeNull();
  program.kill();
  await program.exited;
  expect(await program.stderr.text()).toBe("");
  await hub.stop();
});
