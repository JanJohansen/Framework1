import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { light, type Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, secretOf, startWaiting } from "./approving.ts";
import { expectError, settle } from "./helpers.ts";

// The configuration of an object is changed by an administrator only, is kept for every object, and survives a restart of F1.
let hub: TestHub;
let administrator: Client;
let owner: Client;
let device: Client;
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "f1-configuration-"));
  hub = await startTestHub({ approveAll: false, file: join(folder, "saved.db") });
  administrator = await connectAdministrator(hub, "browser-1");
  owner = await connectApproved("hue");
  device = await connectApproved("kitchen");
  owner.announce("lamp-3", { type: [light] });
  await settle();
});

afterEach(async () => {
  await hub.stop();
  await rm(folder, { recursive: true, force: true });
});

/** Connects a client and lets the administrator approve it. */
async function connectApproved(name: string): Promise<Client> {
  const { connected } = await startWaiting(hub, name);
  await administrator.call(`client/${name}:calls.approve`);
  return connected;
}

test("an administrator sets the configuration of an object, and it is read back and followed", async () => {
  const following = administrator.subscribe("hue/lamp-3:config");
  await following.ready;
  await administrator.patch("hue/lamp-3", { config: { transition: 2, room: "kitchen" } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 2, room: "kitchen" });
  expect(following.data).toEqual({ transition: 2, room: "kitchen" });
  following.cancel();
});

test("a patch of the configuration changes only the fields it names, and null removes one", async () => {
  await administrator.patch("hue/lamp-3", { config: { transition: 2, room: "kitchen" } });
  await administrator.patch("hue/lamp-3", { config: { transition: 5, room: null } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 5 });
});

test("a client that is not an administrator cannot change the configuration, and neither can the owner", async () => {
  await expectError(device.patch("hue/lamp-3", { config: { transition: 2 } }), "not-allowed");
  await expectError(owner.patch("hue/lamp-3", { config: { transition: 2 } }), "not-allowed");
  await settle();
  // Nothing is set and nothing is described, so the configuration is empty.
  expect(await administrator.get("hue/lamp-3:config")).toEqual({});
});

test("the configuration of an object that does not exist is refused", async () => {
  await expectError(administrator.patch("hue/nothing", { config: { transition: 2 } }), "not-found");
});

test("the configuration survives a restart of F1, also for an object that is not saved", async () => {
  await administrator.patch("hue/lamp-3", { config: { transition: 2 } });
  await settle();
  await hub.stop();
  hub = await startTestHub({ approveAll: false, file: join(folder, "saved.db") });
  // The saved approvals connect at once, so the clients that were approved before the restart are connected again directly.
  administrator = await connectAdministrator(hub, "browser-2");
  const again = await hub.connect("hue", { secret: secretOf("hue") });
  again.announce("lamp-3", { type: [light] });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 2 });
});

test("the owner describes its configuration, and the defaults are read until an administrator changes them", async () => {
  await owner.patch("hue/lamp-3", { definition: { config: { transition: { valueType: "number@1", description: "Seconds to fade", default: 1 } } } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 1 });
  await administrator.patch("hue/lamp-3", { config: { transition: 2 } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 2 });
});

test("a value that does not fit the described field is refused, and an undescribed field is accepted", async () => {
  await owner.patch("hue/lamp-3", { definition: { config: { transition: { valueType: { type: "number@1", min: 0 }, description: "Seconds to fade" } } } });
  await settle();
  await expectError(administrator.patch("hue/lamp-3", { config: { transition: "slow" } }), "invalid");
  await expectError(administrator.patch("hue/lamp-3", { config: { transition: -1 } }), "invalid");
  await administrator.patch("hue/lamp-3", { config: { anything: "goes" } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ anything: "goes" });
});

test("a configuration field needs a value type, and a default must fit it", async () => {
  // Written without a value type on purpose, which the types do not allow.
  await expectError(owner.patch("hue/lamp-3", { definition: { config: { transition: { description: "Seconds", default: 1 } } } } as never), "invalid");
  await expectError(owner.patch("hue/lamp-3", { definition: { config: { transition: { valueType: "number@1", description: "Seconds", default: "one" } } } }), "invalid");
});

test("a secret text is seen by others only as whether it is set, and is kept by the Core DB", async () => {
  await owner.patch("hue/lamp-3", { definition: { config: { token: { valueType: "string@1", description: "The access token", secret: true }, room: { valueType: "string@1", description: "The room" } } } });
  await settle();
  await administrator.patch("hue/lamp-3", { config: { token: "abc", room: "kitchen" } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ token: { set: true }, room: "kitchen" });
  expect(await administrator.get("hue/lamp-3:config.token")).toEqual({ set: true });
  await administrator.patch("hue/lamp-3", { config: { token: null } });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ room: "kitchen" });
});

test("a secret text stays secret across a restart of F1", async () => {
  await owner.patch("hue/lamp-3", { definition: { config: { token: { valueType: "string@1", description: "The access token", secret: true } } } });
  await administrator.patch("hue/lamp-3", { config: { token: "abc" } });
  await settle();
  await hub.stop();
  hub = await startTestHub({ approveAll: false, file: join(folder, "saved.db") });
  administrator = await connectAdministrator(hub, "browser-3");
  const again = await hub.connect("hue", { secret: secretOf("hue") });
  again.announce("lamp-3", { type: [light] });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ token: { set: true } });
});
