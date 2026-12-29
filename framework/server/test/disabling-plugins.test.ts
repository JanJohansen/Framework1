import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { InstalledPlugin } from "@f1/core";
import type { Client, F1Error } from "@f1/sdk";
import { holdTimers } from "@f1/test-hub";
import { startServer, type Server } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";

const pluginIn = (file: string): InstalledPlugin => ({ name: "test", title: "Test plugin", serverFile: `${import.meta.dir}/${file}` });

const endings: (() => unknown)[] = [];
let dataFolder: string;
let server: Server;
let administrator: Client;
let started: Mock<typeof Bun.spawn>;

beforeEach(async () => {
  dataFolder = await mkdtemp(`${tmpdir()}/f1-disabling-plugins-`);
  endings.push(() => rm(dataFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const written = spyOn(console, "error").mockImplementation(() => {});
  endings.push(() => written.mockRestore());
  started = spyOn(Bun, "spawn");
  endings.push(() => started.mockRestore());
});

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

/** Starts F1, also a second time with what has been saved. */
async function start(...plugins: InstalledPlugin[]) {
  server = await startServer({ port: 0, plugins, dataFolder });
  endings.push(server.stop);
  administrator = await connectApproved(server.address, dataFolder);
  endings.push(administrator.close);
}

async function stop() {
  administrator.close();
  await server.stop();
}

async function until(condition: () => boolean): Promise<void> {
  while (!condition()) await Bun.sleep(1);
}

const setDisabled = (value: boolean, name = "test", client = administrator) => client.call(`plugin/${name}:calls.setDisabled`, { value });
const isDisabled = (name = "test") => administrator.get(`plugin/${name}:outputs.disabled.value`);
const errorOf = (name = "test") => administrator.get(`plugin/${name}:outputs.error.value`);

/** The process that the plugin runs in, when it has said so. `other` is one that it must not be. */
async function currentProcess(other?: number): Promise<number> {
  const id = administrator.subscribe("test/process:outputs.id.value");
  await until(() => typeof id.data === "number" && id.data !== other);
  id.cancel();
  return id.data as number;
}

function isRunning(processId: number): boolean {
  try {
    return process.kill(processId, 0);
  } catch {
    return false;
  }
}

test("a disabled plugin is stopped without counting as failed, and is started when it is enabled", async () => {
  await start(pluginIn("test-plugin.ts"));
  const first = await currentProcess();
  expect(await isDisabled()).toBe(false);
  expect(await setDisabled(true)).toBeNull();
  expect(await isDisabled()).toBe(true);
  await until(() => !isRunning(first));
  await Bun.sleep(100);
  expect(started).toHaveBeenCalledTimes(1);
  expect(await errorOf()).toEqual([]);
  // Asking for what is so already changes nothing.
  await setDisabled(true);

  await setDisabled(false);
  const second = await currentProcess(first);
  expect(await isDisabled()).toBe(false);
  await setDisabled(false);
  expect(await currentProcess()).toBe(second);
  expect(started).toHaveBeenCalledTimes(2);
});

test("a plugin that is enabled while it is being stopped is started once it has stopped", async () => {
  await start(pluginIn("test-plugin.ts"));
  const first = await currentProcess();
  await Promise.all([setDisabled(true), setDisabled(false)]);
  await currentProcess(first);
  expect(isRunning(first)).toBe(false);
  expect(started).toHaveBeenCalledTimes(2);
  expect(await errorOf()).toEqual([]);
});

test("a plugin stays disabled when F1 is started again, until it is enabled", async () => {
  await start(pluginIn("test-plugin.ts"));
  await currentProcess();
  await setDisabled(true);
  await stop();
  started.mockClear();

  await start(pluginIn("test-plugin.ts"));
  expect(await isDisabled()).toBe(true);
  await Bun.sleep(50);
  expect(started).not.toHaveBeenCalled();
  await setDisabled(false);
  await currentProcess();
  await stop();

  await start(pluginIn("test-plugin.ts"));
  expect(await isDisabled()).toBe(false);
  await currentProcess();
});

test("a restart that was waiting is cancelled, and what was wrong is no longer shown", async () => {
  const pause = holdTimers(1000);
  endings.push(pause.release);
  await start(pluginIn("crashing-plugin.ts"));
  // It is started at once the first time, and then waits for a second.
  await until(() => started.mock.calls.length === 2);
  await (started.mock.results[1]!.value as Bun.Subprocess).exited;
  while ((await errorOf()) === undefined || ((await errorOf()) as string[]).length === 0) await Bun.sleep(1);
  await until(() => pause.waiting === 1);
  await setDisabled(true);
  expect(pause.waiting).toBe(0);
  expect(started).toHaveBeenCalledTimes(2);
  expect(await errorOf()).toEqual([]);
  // It is a new beginning, so the plugin does not have to wait for its next chance.
  await setDisabled(false);
  await until(() => started.mock.calls.length === 4);
});

test("only an administrator can disable a plugin", async () => {
  await start(pluginIn("test-plugin.ts"));
  const other = await connectApproved(server.address, dataFolder, "phone");
  endings.push(other.close);
  await administrator.call("client/phone:calls.setAdministrator", { value: false });
  expect(await setDisabled(true, "test", other).catch(({ code }: F1Error) => code)).toBe("not-allowed");
  expect(await isDisabled()).toBe(false);
});

test("a plugin that is marked as needed cannot be disabled, and the refusal says why", async () => {
  await start({ ...pluginIn("test-plugin.ts"), neededFor: "to approve new devices" });
  const { code, message } = (await setDisabled(true).catch((error) => error)) as F1Error;
  expect(code).toBe("conflict");
  expect(message).toBe('"Test plugin" cannot be disabled, because it is needed to approve new devices');
  // A page can see beforehand that there is nothing to click.
  expect(await administrator.get("plugin/test")).not.toHaveProperty("calls.setDisabled");
  expect(isRunning(await currentProcess())).toBe(true);
});

test("a plugin that was disabled before it was marked as needed runs again", async () => {
  await start(pluginIn("test-plugin.ts"));
  await setDisabled(true);
  await stop();
  await start({ ...pluginIn("test-plugin.ts"), neededFor: "to approve new devices" });
  await currentProcess();
  expect(await isDisabled()).toBe(false);
});

test("a plugin without a plugin server can be disabled too", async () => {
  await start({ name: "clock", title: "Clock", ui: "/plugins/clock/index.js" });
  await setDisabled(true, "clock");
  expect(await isDisabled("clock")).toBe(true);
  expect(await administrator.get("plugin/clock:outputs.ui.value")).toBe("/plugins/clock/index.js");
  await setDisabled(false, "clock");
  expect(await isDisabled("clock")).toBe(false);
  expect(started).not.toHaveBeenCalled();
});
