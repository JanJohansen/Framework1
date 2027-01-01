import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { notification, type Client } from "@f1/sdk";
import { holdTimers } from "@f1/test-hub";
import { startServer, type ServerOptions } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";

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

/** Lets the test decide when this time has passed. */
function hold(milliseconds: number) {
  const timers = holdTimers(milliseconds);
  endings.push(timers.release);
  return timers;
}

/** Starts F1 with one of the test plugins, and an approved browser. */
async function start(serverFile: string, times?: ServerOptions["times"], uiProblem?: string) {
  const plugins = [{ name: "test", title: "Test plugin", serverFile: `${import.meta.dir}/${serverFile}`, uiProblem }];
  const server = await startServer({ port: 0, plugins, dataFolder, times });
  endings.push(server.stop);
  browser = await connectApproved(server.address, dataFolder);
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

test("a plugin that does not end when F1 stops is ended by force, and F1 says which one", async () => {
  const stopWithin = 10_007;
  const timers = hold(stopWithin);
  const spawn = Bun.spawn;
  // Windows ends any process at once, so this one does not hear the signal. On Linux, a program can ignore it.
  const spawning = spyOn(Bun, "spawn").mockImplementation(((...given: Parameters<typeof Bun.spawn>) => {
    const process = spawn(...given);
    const kill = process.kill.bind(process);
    Object.defineProperty(process, "kill", { value: (signal?: NodeJS.Signals) => signal === "SIGKILL" && kill(signal) });
    return process;
  }) as typeof Bun.spawn);
  endings.push(() => spawning.mockRestore());
  const plugins = [{ name: "test", title: "Test plugin", serverFile: `${import.meta.dir}/faulty-plugin.ts` }];
  const server = await startServer({ port: 0, plugins, dataFolder, times: { stopWithin } });
  const stopped = server.stop();
  await until(() => timers.waiting === 1);
  expect(written).not.toHaveBeenCalled();
  timers.pass();
  await stopped;
  expect(written).toHaveBeenCalledWith("Test plugin: The plugin did not stop within 10 seconds, and has been ended by force");
  // Everything is saved and closed, so F1 can be started again with it.
  await (await startServer({ port: 0, plugins: [], dataFolder })).stop();
});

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
  const pingEvery = 12_345;
  const pings = hold(pingEvery);
  const { order, errors, currentProcess } = await startObedient({ pingEvery });
  const first = currentProcess();
  await order("hang");
  while (isRunning(first)) {
    pings.pass();
    // The browser has answered when its next message has arrived.
    for (let round = 0; round < 2; round++) await browser.get("plugin/test");
  }
  await until(() => currentProcess() !== first);
  expect(isRunning(first)).toBe(false);
  expect(errors.slice(-2)).toEqual([["The plugin did not answer and was stopped"], []]);
});

test("administrators are told about a plugin that has stopped and is not back at once, until it works again", async () => {
  await start("crashing-plugin.ts", { notifyAfter: 10 });
  const told = browser.subscribe({ type: notification }, ["outputs"]);
  await until(() => Object.keys(told.data).length === 1);
  expect(Object.values(told.data)[0]!.outputs).toMatchObject({ title: { value: "The plugin Test plugin has stopped" }, text: { value: "The plugin has stopped (exit code 1)" }, level: { value: "warning" }, to: { value: ["role:administrator"] } });
  await browser.call("plugin/test:calls.setDisabled", { value: true });
  await until(() => Object.keys(told.data).length === 0);
});

test("nobody is told about one that is back at once", async () => {
  const notifyAfter = 12_345;
  const waiting = hold(notifyAfter);
  const { order, currentProcess } = await startObedient({ notifyAfter });
  const first = currentProcess();
  await order("crash");
  await until(() => currentProcess() !== first);
  expect(waiting.waiting).toBe(0);
  expect(await browser.get({ type: notification })).toEqual({});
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
  // Timers that have nothing to do with the restarts. They are known by lengths that nothing else has.
  const others = { connectWithin: 12_345, historyAfter: 54_321, backupAfter: 65_432, notifyAfter: 43_210, lookAtDiskEvery: 32_109 };
  /** How long the values of objects wait before they are saved, such as when a client was last connected. */
  const lateSaving = 5000;
  const waiting = spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, pause: number) => {
    if (pause === lateSaving || Object.values(others).includes(pause)) return realSetTimeout(run, pause);
    pauses.push(pause);
    return realSetTimeout(run, 0);
  }) as typeof setTimeout);
  try {
    await start("crashing-plugin.ts", others);
    await until(() => pauses.length >= 9);
    expect(pauses.slice(0, 9)).toEqual([0, 1000, 2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000]);
  } finally {
    waiting.mockRestore();
  }
  expect(await browser.get("plugin/test:outputs.error.value")).toEqual(["The plugin has stopped (exit code 1)"]);
});

test("a plugin that has worked for a while is restarted at once again", async () => {
  const steadyAfter = 12_345;
  const steady = hold(steadyAfter);
  // The pause before the second restart in a row. It never passes here, so the plugin comes back only when there is no pause.
  const pause = hold(1000);
  const { order, currentProcess } = await startObedient({ steadyAfter });
  for (let crashes = 0; crashes < 3; crashes++) {
    const previous = currentProcess();
    steady.pass();
    await order("crash");
    await until(() => currentProcess() !== previous);
  }
  expect(pause.waiting).toBe(0);
});
