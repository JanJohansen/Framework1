import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { connect, type Client } from "@f1/sdk";
import { createAdministratorCode } from "@f1/core";
import { openCoreDb } from "../src/data-folder.ts";
import { startServer, type ServerOptions } from "../src/server.ts";

const endings: (() => unknown)[] = [];
let dataFolder: string;
let browser: Client;
let written: Mock<typeof console.error>;

beforeEach(async () => {
  dataFolder = await mkdtemp(`${tmpdir()}/f1-faulty-`);
  endings.push(() => rm(dataFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  // The server also says in the console that a plugin has stopped.
  written = spyOn(console, "error").mockImplementation(() => {});
  endings.push(() => written.mockRestore());
});

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

/** Starts F1 with one of the test plugins, and an approved browser. */
async function start(serverFile: string, times?: ServerOptions["times"], uiProblem?: string) {
  const plugins = [{ name: "test", title: "Test plugin", serverFile: `${import.meta.dir}/${serverFile}`, uiProblem }];
  const server = await startServer({ port: 0, plugins, dataFolder, times });
  endings.push(server.stop);
  const coreDb = openCoreDb(dataFolder);
  const code = await createAdministratorCode(coreDb);
  await coreDb.close();
  const onWaiting = (_: string, enter: (code: string) => Promise<void>) => void enter(code);
  browser = await connect({ url: server.address.replace("http", "ws"), name: "browser-1", secret: "made-up", onWaiting });
  endings.push(browser.close);
}

/** Starts the plugin that does what it is told, and follows its process and what its object says is wrong. */
async function startObedient(times?: ServerOptions["times"], uiProblem?: string) {
  await start("faulty-plugin.ts", times, uiProblem);
  // An order is an event, so nobody gets it before the plugin has subscribed.
  let listening = Promise.withResolvers<void>();
  const orders = browser.announce("orders", {
    type: ["orders@1"],
    whileNeeded: {
      order: () => {
        listening.resolve();
        return () => (listening = Promise.withResolvers<void>());
      },
    },
  });
  const order = async (what: string) => {
    await listening.promise;
    orders.emit("order", what);
  };
  const processId = browser.subscribe("test/process:outputs.id.value");
  const error = browser.subscribe("plugin/test:outputs.error.value");
  const errors: unknown[] = [];
  error.onChange((texts) => errors.push(texts));
  await until(() => typeof processId.data === "number");
  return { order, errors, currentProcess: () => processId.data as number };
}

async function until(condition: () => boolean): Promise<void> {
  while (!condition()) await Bun.sleep(1);
}

function isRunning(processId: number): boolean {
  try {
    return process.kill(processId, 0);
  } catch {
    return false;
  }
}

test("a plugin that crashes is restarted at once, and its object says what happened until it works", async () => {
  const { order, errors, currentProcess } = await startObedient();
  const first = currentProcess();
  await order("crash");
  await until(() => currentProcess() !== first);
  expect(errors.slice(-2)).toEqual([["The plugin has stopped (exit code 3)"], []]);
  expect(written).toHaveBeenCalledWith("Test plugin: The plugin has stopped (exit code 3)");
});

test("what a plugin has said about itself is replaced when it crashes, and gone when it has been restarted", async () => {
  const { order, errors, currentProcess } = await startObedient();
  const first = currentProcess();
  await order("complain");
  await until(() => errors.length > 1);
  await order("crash");
  await until(() => currentProcess() !== first);
  expect(errors.slice(-3)).toEqual([["No answer from 10.0.0.5"], ["The plugin has stopped (exit code 3)"], []]);
});

test("what F1 says about a plugin and what the plugin says itself are shown together, and neither removes the other", async () => {
  const { order, errors, currentProcess } = await startObedient({}, "The UI is broken");
  const first = currentProcess();
  await order("complain");
  await until(() => errors.length > 1);
  await order("stop complaining");
  await until(() => errors.length > 2);
  await order("complain");
  await until(() => errors.length > 3);
  await order("crash");
  await until(() => currentProcess() !== first);
  expect(errors).toEqual([
    ["The UI is broken"],
    ["The UI is broken", "No answer from 10.0.0.5"],
    ["The UI is broken"],
    ["The UI is broken", "No answer from 10.0.0.5"],
    ["The UI is broken", "The plugin has stopped (exit code 3)"],
    ["The UI is broken"],
  ]);
});

test("a plugin that hangs is stopped, and then restarted", async () => {
  const { order, errors, currentProcess } = await startObedient({ pingEvery: 40 });
  const first = currentProcess();
  await order("hang");
  await until(() => currentProcess() !== first);
  expect(isRunning(first)).toBe(false);
  expect(errors.slice(-2)).toEqual([["The plugin did not answer and was stopped"], []]);
});

test("a plugin that never connects is stopped too", async () => {
  await start("silent-plugin.ts", { connectWithin: 60 });
  const error = browser.subscribe("plugin/test:outputs.error.value");
  await until(() => String(error.data).includes("stopped"));
  expect(error.data).toEqual(["The plugin did not connect to Framework1 and was stopped"]);
});

test("a plugin that crashes again and again is restarted after 1, 2 and 4 seconds and so on, up to once a minute", async () => {
  const pauses: number[] = [];
  const realSetTimeout = globalThis.setTimeout;
  const connectWithin = 12_345;
  const waiting = spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, pause: number) => {
    if (pause === connectWithin) return realSetTimeout(run, pause);
    pauses.push(pause);
    return realSetTimeout(run, 0);
  }) as typeof setTimeout);
  try {
    await start("crashing-plugin.ts", { connectWithin });
    await until(() => pauses.length >= 9);
    expect(pauses.slice(0, 9)).toEqual([0, 1000, 2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000]);
  } finally {
    waiting.mockRestore();
  }
  expect(await browser.get("plugin/test:outputs.error.value")).toEqual(["The plugin has stopped (exit code 1)"]);
});

test("a plugin that has worked for a while is restarted at once again", async () => {
  const { order, currentProcess } = await startObedient({ steadyAfter: 0 });
  for (let crashes = 0; crashes < 3; crashes++) {
    const previous = currentProcess();
    const crashedAt = performance.now();
    await order("crash");
    await until(() => currentProcess() !== previous);
    expect(performance.now() - crashedAt).toBeLessThan(1000);
  }
});
