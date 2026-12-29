import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createCoreDb } from "@f1/core-db";
import { startTestHub, type TestHub } from "@f1/test-hub";
import type { Client, LiveObject } from "@f1/sdk";
import { expectError, settle } from "./helpers.ts";

const secret = "the-plugin-secret";
let hub: TestHub;
let reader: Client;

beforeEach(async () => {
  hub = await startTestHub({ plugins: [{ name: "with-server", hasServer: true }, "ui-only"], pluginSecret: secret });
  reader = await hub.connect("reader");
});

afterEach(async () => {
  await hub.stop();
});

/**
 * Connects as a page of a browser does: with an `Origin` that is the address of the hub, which the hub accepts only from its own page.
 * The SDK is not used, since it does not send an `Origin`.
 */
async function connectAsBrowser(name: string): Promise<WebSocket> {
  const origin = hub.url.replace("ws://", "http://");
  const socket = new WebSocket(hub.url, { headers: { origin } });
  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve();
    socket.onerror = () => reject(new Error("the hub did not accept the page"));
  });
  socket.send(JSON.stringify({ op: "hello", protocol: [1], name }));
  await new Promise<void>((resolve) => {
    socket.onmessage = () => resolve();
  });
  return socket;
}

test("an installed plugin is a plugin, a page of a browser is a browser, and any other program is a device", async () => {
  const plugin = await hub.connect("with-server", { secret });
  const browser = await connectAsBrowser("browser-1");
  const device = await hub.connect("kitchen-tablet");
  await settle(plugin, reader);

  expect(await reader.get("client/with-server:outputs.type")).toMatchObject({ value: "plugin" });
  expect(await reader.get("client/browser-1:outputs.type")).toMatchObject({ value: "browser" });
  expect(await reader.get("client/kitchen-tablet:outputs.type")).toMatchObject({ value: "device" });
  browser.close();
  device.close();
});

test("no client can change the type of a client", async () => {
  await hub.connect("kitchen-tablet");
  await expectError(reader.patch("client/kitchen-tablet", { outputs: { type: { value: "plugin" } } }), "not-allowed");
});

test("a plugin says whether it has a plugin server, and no client can change that, not even the plugin itself", async () => {
  expect(await reader.get("plugin/with-server:outputs.server")).toMatchObject({ value: true });
  expect(await reader.get("plugin/ui-only:outputs.server")).toMatchObject({ value: false });
  await expectError(reader.patch("plugin/ui-only", { outputs: { server: { value: true } } }), "not-allowed");
  const plugin = await hub.connect("with-server", { secret });
  await expectError(plugin.patch("plugin/with-server", { outputs: { server: { value: false } } }), "not-allowed");
});

test("what the output `type` was called in an earlier version of F1 is removed", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-renamed-`);
  const file = `${folder}/framework1.sqlite`;
  const coreDb = createCoreDb({ file, historyFile: `${file}.history` });
  await coreDb.set({ id: "client/tablet", data: { type: ["client@1"], persist: true, outputs: { waiting: { value: false }, kind: { value: "browser" } } }, from: "f1" });
  await coreDb.close();
  const later = await startTestHub({ file });
  try {
    const outputs = (await (await later.connect("reader")).get("client/tablet:outputs")) as LiveObject["outputs"];
    expect(outputs.type).toMatchObject({ value: "browser" });
    expect(outputs).not.toHaveProperty("kind");
  } finally {
    await later.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
});
