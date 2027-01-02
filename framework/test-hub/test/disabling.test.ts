import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { connect, type Client } from "@f1/sdk";
import { startTestHub, type TestHub, type TestHubOptions } from "@f1/test-hub";
import { allOutputsOf, connectAdministrator, outputsOf, secretOf, startWaiting } from "./approving.ts";
import { expectError, settle, until } from "./helpers.ts";
import { openRawClient } from "./raw-client.ts";
import { startRelay } from "./relay.ts";

/** So that objects are offline at once, and are kept until the test is over. */
const options: TestHubOptions = { approveAll: false, times: { offlineAfter: 0 } };

let hub: TestHub;
let administrator: Client;

beforeEach(async () => {
  hub = await startTestHub(options);
  administrator = await connectAdministrator(hub, "browser-1");
});

afterEach(async () => {
  await hub.stop();
});

const setDisabled = (name: string, value: boolean) => administrator.call(`client/${name}:calls.setDisabled`, { value });
const withdraw = (name: string) => administrator.call(`client/${name}:calls.withdraw`);

/** Connects a client that the administrator approves. `waits` has what it is told each time it has to wait. */
async function connectOther(name: string, { url = hub.url, administrator: isAdministrator = false } = {}) {
  const waits: { code: string; isDisabled: boolean; enter(code: string): Promise<void> }[] = [];
  const connected = connect({ url, name, secret: secretOf(name), onWaiting: (code, enter, isDisabled) => void waits.push({ code, enter, isDisabled }) });
  await until(() => waits.length === 1);
  await administrator.call(`client/${name}:calls.approve`, { administrator: isAdministrator });
  return { client: await connected, waits };
}

test("a disabled client is shut out and told why, and is back by itself when it is enabled", async () => {
  const { client, waits } = await connectOther("kitchen");
  client.announce("panel", { type: ["panel@1"], outputs: { page: { value: 1 } } });
  await settle(client);

  expect(await setDisabled("kitchen", true)).toBeNull();
  await until(() => client.connection === "waiting");
  expect(waits.map(({ isDisabled }) => isDisabled)).toEqual([false, true]);
  await expectError(client.get("client/browser-1"), "offline");
  await until(async () => (await administrator.get("kitchen/panel:online")) === false);
  // It has been approved, so it does not wait for that.
  expect(await outputsOf(administrator, "client/kitchen")).toEqual({ waiting: false, role: "role/guest", administrator: false, disabled: true, connections: 1, type: "device", error: [] });

  await setDisabled("kitchen", false);
  await until(() => client.connection === "connected");
  await settle(client);
  expect(await administrator.get("kitchen/panel:online")).toBe(true);
  expect((await outputsOf(administrator, "client/kitchen")).disabled).toBe(false);
  client.close();
});

test("a disabled client gets the messages in the protocol, and can do nothing", async () => {
  await connectOther("kitchen").then(({ client }) => client.close());
  await setDisabled("kitchen", true);
  const kitchen = await openRawClient(hub.url);
  kitchen.send({ op: "hello", protocol: [1], name: "kitchen", secret: secretOf("kitchen"), code: "482 913" });
  expect(await kitchen.next()).toEqual({ op: "waiting", disabled: true });
  kitchen.send({ op: "get", request: 1, address: "client/kitchen" });
  expect(await kitchen.next()).toMatchObject({ request: 1, error: { code: "not-allowed", message: expect.stringContaining("disabled") } });
  expect(await administrator.get("client/kitchen:outputs")).not.toHaveProperty("code");
  await setDisabled("kitchen", false);
  expect(await kitchen.next()).toMatchObject({ op: "welcome" });
});

test("all connections of a client are ended, and those who wait for it are told", async () => {
  const { client } = await connectOther("kitchen");
  const second = await hub.connect("kitchen", { secret: secretOf("kitchen"), onWaiting: () => {} });
  client.announce("panel", { type: ["panel@1"], onCall: { show: () => new Promise(() => {}) } });
  await settle(client);
  const result = administrator.call("kitchen/panel:calls.show");
  await settle(administrator, client);
  await setDisabled("kitchen", true);
  await expectError(result, "result-unknown");
  await until(() => client.connection === "waiting" && second.connection === "waiting");
  client.close();
});

test("an administrator that is disabled may not do anything, and the last one cannot be disabled", async () => {
  expect(await expectError(setDisabled("browser-1", true), "conflict")).toContain("last administrator");
  const { client: kitchen } = await connectOther("kitchen", { administrator: true });
  await setDisabled("kitchen", true);
  // The other one is an administrator still, but it is disabled.
  await expectError(setDisabled("browser-1", true), "conflict");
  await expectError(administrator.call("client/browser-1:calls.setAdministrator", { value: false }), "conflict");
  await setDisabled("kitchen", false);
  await until(() => kitchen.connection === "connected");
  await kitchen.call("client/browser-1:calls.setDisabled", { value: true });
  await expectError(kitchen.call("client/kitchen:calls.setDisabled", { value: true }), "conflict");
  kitchen.close();
});

test("an administrator that disables itself gets the answer first", async () => {
  const { client: kitchen } = await connectOther("kitchen", { administrator: true });
  expect(await kitchen.call("client/kitchen:calls.setDisabled", { value: true })).toBeNull();
  await until(() => kitchen.connection === "waiting");
  kitchen.close();
});

test("a disabled client is withdrawn, and it then waits as a new one", async () => {
  const { client, waits } = await connectOther("kitchen", { administrator: true });
  client.announce("panel", { type: ["panel@1"] });
  await settle(client);
  await setDisabled("kitchen", true);
  await until(() => waits.length === 2);
  expect(await withdraw("kitchen")).toBeNull();
  await expectError(administrator.get("kitchen/panel"), "not-found");
  await until(() => waits.length === 3);
  expect(waits[2]).toMatchObject({ isDisabled: false, code: waits[0]!.code });
  expect(await outputsOf(administrator, "client/kitchen")).toEqual({
    waiting: true,
    administrator: false,
    disabled: false,
    connections: 1,
    type: "device",
    code: waits[0]!.code,
    error: [],
  });
  await administrator.call("client/kitchen:calls.approve");
  await until(() => client.connection === "connected");
  await settle(client);
  expect(await administrator.get("kitchen/panel:online")).toBe(true);
  client.close();
});

test("a client that is connected is withdrawn in one step, and is disconnected with its objects gone", async () => {
  const { client, waits } = await connectOther("kitchen", { administrator: true });
  const second = await hub.connect("kitchen", { secret: secretOf("kitchen"), onWaiting: () => {} });
  client.announce("panel", { type: ["panel@1"], persist: true });
  await settle(client);
  expect(await withdraw("kitchen")).toBeNull();
  await until(() => waits.length === 2 && second.connection === "waiting");
  expect(waits[1]).toMatchObject({ isDisabled: false });
  await expectError(client.get("client/browser-1"), "offline");
  await expectError(administrator.get("kitchen/panel"), "not-found");
  expect(await outputsOf(administrator, "client/kitchen")).toMatchObject({ waiting: true, administrator: false, connections: 2 });
  client.close();
  second.close();
  await until(async () => (await administrator.get("client/kitchen").catch(() => undefined)) === undefined);
});

test("the last administrator cannot be withdrawn, and another one that withdraws itself gets the answer first", async () => {
  expect(await expectError(withdraw("browser-1"), "conflict")).toContain("last administrator");
  const { client: kitchen } = await connectOther("kitchen", { administrator: true });
  expect(await kitchen.call("client/kitchen:calls.withdraw")).toBeNull();
  await until(() => kitchen.connection === "waiting");
  kitchen.close();
});

test("a program that is an administrator, such as an AI agent, does not count when the last browser is about to be removed", async () => {
  const { client: agent } = await connectOther("agent", { administrator: true });
  const browser = new WebSocket(hub.url, { headers: { origin: hub.url.replace("ws", "http") } } as never);
  await new Promise((resolve) => (browser.onopen = resolve));
  browser.send(JSON.stringify({ op: "hello", protocol: [1], name: "tablet", secret: secretOf("tablet") }));
  await until(async () => (await administrator.get("client/tablet").catch(() => undefined)) !== undefined);
  await administrator.call("client/tablet:calls.approve", { administrator: true });
  for (const refused of [withdraw("tablet"), setDisabled("tablet", true)]) expect(await expectError(refused, "conflict")).toContain("last administrator");
  // The other way around, there is still somebody who can approve.
  expect(await withdraw("agent")).toBeNull();
  agent.close();
  browser.close();
});

test("F1 saves when each client was last connected, and from where", async () => {
  const before = Date.now();
  const { client } = await connectOther("kitchen");
  const connected = await allOutputsOf(administrator, "client/kitchen");
  expect(connected.networkAddress).toBe("127.0.0.1");
  expect(connected.lastConnected).toBeWithin(before, Date.now() + 1);
  await Bun.sleep(20);
  const closing = Date.now();
  client.close();
  await until(async () => (await outputsOf(administrator, "client/kitchen")).connections === 0);
  const { lastConnected } = await allOutputsOf(administrator, "client/kitchen");
  expect(lastConnected).toBeGreaterThanOrEqual(closing);
});

test("a withdrawn client that is not connected is forgotten, and its name and secret are free", async () => {
  await connectOther("kitchen").then(({ client }) => client.close());
  await setDisabled("kitchen", true);
  await until(async () => (await outputsOf(administrator, "client/kitchen")).connections === 0);
  await withdraw("kitchen");
  await expectError(administrator.get("client/kitchen"), "not-found");
  const other = await openRawClient(hub.url);
  other.send({ op: "hello", protocol: [1], name: "kitchen", secret: "another secret" });
  expect(await other.next()).toEqual({ op: "waiting" });
});

test("the administrator code is a way back in for a disabled client", async () => {
  const { client, waits } = await connectOther("kitchen");
  await setDisabled("kitchen", true);
  await until(() => waits.length === 2);
  await waits[1]!.enter(await hub.createAdministratorCode());
  expect(client.connection).toBe("connected");
  expect(await outputsOf(client, "client/kitchen")).toMatchObject({ administrator: true, disabled: false, waiting: false });
  client.close();
});

test("what cannot be done now is refused with a text for a person", async () => {
  await startWaiting(hub, "phone");
  for (const refused of [setDisabled("phone", true), withdraw("phone")]) expect(await expectError(refused, "conflict")).toContain("phone");
  const { client: kitchen } = await connectOther("kitchen");
  await expectError(kitchen.call("client/browser-1:calls.setDisabled", { value: true }), "not-allowed");
  await expectError(kitchen.call("client/browser-1:calls.withdraw"), "not-allowed");
  // Asking for what is so already changes nothing.
  await setDisabled("kitchen", false);
  await settle(kitchen);
  expect(kitchen.connection).toBe("connected");
  kitchen.close();
});

test("the complete example: a client is approved, disabled, enabled and withdrawn, with a restart in between", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-disabling-`);
  const start = () => startTestHub({ ...options, file: `${folder}/framework1.sqlite` });
  await hub.stop();
  hub = await start();
  const relay = await startRelay(hub.url);
  try {
    administrator = await connectAdministrator(hub, "a");
    const { client: b, waits } = await connectOther("b", { url: relay.url });
    b.announce("lamp", { type: ["lamp@1"] });
    await settle(b);
    expect(await administrator.get("b/lamp:online")).toBe(true);

    await setDisabled("b", true);
    await until(() => waits.at(-1)!.isDisabled);
    await until(async () => (await administrator.get("b/lamp:online")) === false);

    await connectOther("c").then(({ client }) => client.close());
    await until(async () => (await outputsOf(administrator, "client/c")).connections === 0);
    const { lastConnected } = await allOutputsOf(administrator, "client/c");

    const count = waits.length;
    await hub.stop();
    hub = await start();
    relay.leadTo(hub.url);
    administrator = await hub.connect("a", { secret: secretOf("a") });
    await until(() => waits.length > count);
    expect(waits.at(-1)!.isDisabled).toBe(true);
    await expectError(administrator.get("b/lamp"), "not-found");
    expect((await allOutputsOf(administrator, "client/c")).lastConnected).toBe(lastConnected);

    await setDisabled("b", false);
    await until(() => b.connection === "connected");
    await settle(b);
    expect(await administrator.get("b/lamp:online")).toBe(true);
    await expectError(b.call("client/a:calls.withdraw"), "not-allowed");

    await setDisabled("b", true);
    await withdraw("b");
    await expectError(administrator.get("b/lamp"), "not-found");
    await until(() => !waits.at(-1)!.isDisabled);
    expect((await outputsOf(administrator, "client/b")).code).toBe(waits.at(-1)!.code);
    b.close();
  } finally {
    await relay.stop();
    await hub.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
});
