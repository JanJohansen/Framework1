import { afterEach, beforeEach, expect, test } from "bun:test";
import { block, startFlows, type RunningFlows } from "./running-flows.ts";

// The plugin server as F1 runs it: a program of its own.
let flows: RunningFlows;
let program: Bun.Subprocess<"ignore", "pipe", "pipe">;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(async () => {
  program.kill();
  await program.exited;
  await flows.stop();
});

/** Takes over from the engine that the test began with, and is finished when it answers. */
async function run() {
  flows.engine.stop();
  flows.plugin.close();
  const environment = { F1_ADDRESS: flows.hub.url, F1_NAME: "flow", F1_SECRET: "made-up" };
  program = Bun.spawn([process.execPath, Bun.fileURLToPath(import.meta.resolve("@f1/flow/plugin-server"))], { cwd: import.meta.dir, env: environment, stdout: "pipe", stderr: "pipe" });
  while (await flows.browser.call("flow/engine:calls.create", { name: "Ready" }).catch(() => true) === true) await Bun.sleep(5);
}

test("the program runs the flows that were saved, and an error that a script does not wait for is an error of the script", async () => {
  const lost = block("n1", "script", { code: `function setup() {\nPromise.reject(new Error("Lost")); }` });
  const loud = block("n2", "script", { code: `function setup() { queueMicrotask(() => { throw new Error("Loud"); }); }` });
  const fine = block("n3", "script", { outputs: [{ name: "works", valueType: "boolean@1" }], code: `async function setup() { await new Promise((resolve) => setTimeout(resolve, 20)); outputs.works.value = true; }` });
  const flow = await flows.browser.call("flow/engine:calls.create", { name: "Test" });
  await flows.browser.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes: [lost, loud, fine], links: [] } });
  await run();
  await flows.browser.call(`${flow}:calls.deploy`);
  await flows.untilIs(`${flow}/n1:outputs.error.value`, ["Line 2: Lost"]);
  await flows.untilIs(`${flow}/n2:outputs.error.value`, ["Line 1: Loud"]);
  await flows.untilIs(`${flow}/n3:outputs.works.value`, true);
  expect(await flows.read(`${flow}:outputs.running.value`)).toBe(true);
});
