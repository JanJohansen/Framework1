import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, outputsOf, secretOf, startWaiting } from "./approving.ts";
import { expectError } from "./helpers.ts";

let hub: TestHub;
let administrator: Client;

beforeEach(async () => {
  hub = await startTestHub({ approveAll: false });
  administrator = await connectAdministrator(hub, "browser-1");
});

afterEach(async () => {
  await hub.stop();
});

/** Connects a client that the administrator has approved. */
async function connectOther(name: string, given = {}): Promise<Client> {
  const { connected } = await startWaiting(hub, name);
  await administrator.call(`client/${name}:calls.approve`, given);
  return connected;
}

test("an administrator approves a waiting client, which is let in on all its connections", async () => {
  const first = await startWaiting(hub, "kitchen");
  const second = await startWaiting(hub, "kitchen");
  expect(await administrator.call("client/kitchen:calls.approve")).toBeNull();
  await first.connected;
  const kitchen = await second.connected;
  expect(await outputsOf(kitchen, "client/kitchen")).toEqual({ waiting: false, role: "role/guest", administrator: false, disabled: false, connections: 2, type: "device", error: [] });
  await kitchen.get("client/browser-1");
});

test("a client can become an administrator when it is approved", async () => {
  const kitchen = await connectOther("kitchen", { administrator: true });
  await startWaiting(hub, "phone");
  await kitchen.call("client/phone:calls.approve");
  expect((await outputsOf(kitchen, "client/phone")).waiting).toBe(false);
});

test("a client can become an administrator later, and stop being one", async () => {
  const kitchen = await connectOther("kitchen");
  await startWaiting(hub, "phone");
  await expectError(kitchen.call("client/phone:calls.approve"), "not-allowed");

  await administrator.call("client/kitchen:calls.setAdministrator", { value: true });
  await kitchen.call("client/browser-1:calls.setAdministrator", { value: false });
  await expectError(administrator.call("client/phone:calls.approve"), "not-allowed");
  await kitchen.call("client/phone:calls.approve");
});

test("nobody but an administrator can do any of this", async () => {
  const kitchen = await connectOther("kitchen");
  await startWaiting(hub, "phone");
  await expectError(kitchen.call("client/kitchen:calls.setAdministrator", { value: true }), "not-allowed");
  await expectError(kitchen.call("client/phone:calls.approve", { administrator: true }), "not-allowed");
  // Not even learning whether it would have been possible.
  await expectError(kitchen.call("client/browser-1:calls.setAdministrator", { value: false }), "not-allowed");
  expect((await outputsOf(kitchen, "client/phone")).waiting).toBe(true);
});

test("the last administrator cannot be demoted, also while another one is not connected", async () => {
  expect(await expectError(administrator.call("client/browser-1:calls.setAdministrator", { value: false }), "conflict")).toContain("last administrator");
  const kitchen = await connectOther("kitchen", { administrator: true });
  kitchen.close();
  await administrator.call("client/browser-1:calls.setAdministrator", { value: false });
  expect((await outputsOf(administrator, "client/browser-1")).administrator).toBe(false);
});

test("what cannot be done now is refused with a text for a person", async () => {
  await connectOther("kitchen");
  expect(await expectError(administrator.call("client/kitchen:calls.approve"), "conflict")).toContain("kitchen");
  await startWaiting(hub, "phone");
  expect(await expectError(administrator.call("client/phone:calls.setAdministrator", { value: true }), "conflict")).toContain("phone");
  await expectError(administrator.call("client/nobody:calls.approve"), "not-found");
  await expectError(administrator.call("client/kitchen:calls.explode"), "not-found");
});

test("the calls are described, and their arguments are checked as everywhere else", async () => {
  await startWaiting(hub, "phone");
  expect(await administrator.get("client/phone:calls")).toMatchObject({ approve: {}, setAdministrator: {} });
  expect(await administrator.get("type/client@1:definition.calls.setAdministrator.arguments.value.valueType")).toBe("boolean@1");
  expect(await expectError(administrator.call("client/phone:calls.setAdministrator"), "invalid")).toBe('"value" is missing');
  await expectError(administrator.call("client/phone:calls.approve", { administrator: "yes" }), "invalid");
  await administrator.call("client/phone:calls.approve", { f1Timeout: 5000 });
});

test("the client of an installed plugin cannot be made an administrator", async () => {
  await hub.stop();
  hub = await startTestHub({ approveAll: false, plugins: ["hue"], pluginSecret: secretOf("hue") });
  administrator = await connectAdministrator(hub, "browser-1");
  await hub.connect("hue", { secret: secretOf("hue") });
  for (const [call, given] of [["approve", {}], ["setAdministrator", { value: true }]] as const) {
    expect(await expectError(administrator.call(`client/hue:calls.${call}`, given), "conflict")).toContain("plugin");
  }
});

test("what has been decided survives a restart", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-administrators-`);
  const start = () => startTestHub({ approveAll: false, file: `${folder}/framework1.sqlite` });
  await hub.stop();
  hub = await start();
  try {
    administrator = await connectAdministrator(hub, "browser-1");
    await connectOther("kitchen");
    await connectOther("phone", { administrator: true });
    await administrator.call("client/browser-1:calls.setAdministrator", { value: false });
    await hub.stop();

    hub = await start();
    const kitchen = await hub.connect("kitchen", { secret: secretOf("kitchen") });
    const phone = await hub.connect("phone", { secret: secretOf("phone") });
    await hub.connect("browser-1", { secret: secretOf("browser-1") });
    await expectError(kitchen.call("client/kitchen:calls.setAdministrator", { value: true }), "not-allowed");
    expect((await outputsOf(phone, "client/browser-1")).administrator).toBe(false);
    await phone.call("client/browser-1:calls.setAdministrator", { value: true });
  } finally {
    await hub.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
});
