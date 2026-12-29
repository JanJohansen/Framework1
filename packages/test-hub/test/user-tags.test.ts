import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@f1/sdk";
import { light } from "@f1/test-hub/types";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, secretOf, startWaiting } from "./approving.ts";
import { expectError, settle } from "./helpers.ts";

// User tags are set by an administrator only, are kept apart from the owner's tags, and survive a restart of F1 like the configuration does.
let hub: TestHub;
let administrator: Client;
let owner: Client;
let device: Client;
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "f1-user-tags-"));
  hub = await startTestHub({ approveAll: false, file: join(folder, "saved.db") });
  administrator = await connectAdministrator(hub, "browser-1");
  owner = await connectApproved("hue");
  device = await connectApproved("kitchen");
  owner.announce("lamp-3", { type: [light], tags: { room: ["kitchen"] } });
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

test("an administrator tags an object with user tags, which are read back", async () => {
  await administrator.patch("hue/lamp-3", { userTags: { room: ["upstairs"] } });
  await settle();
  expect(await administrator.get("hue/lamp-3:userTags")).toEqual({ room: ["upstairs"] });
});

test("the owner's tags and the user tags are kept apart, and both are in the object", async () => {
  await administrator.patch("hue/lamp-3", { userTags: { room: ["upstairs"], mood: ["calm"] } });
  await settle();
  const object = await administrator.get("hue/lamp-3");
  expect(object.tags).toEqual({ room: ["kitchen"] });
  expect(object.userTags).toEqual({ room: ["upstairs"], mood: ["calm"] });
});

test("a patch of the user tags changes only the tags it names, and null removes one", async () => {
  await administrator.patch("hue/lamp-3", { userTags: { room: ["upstairs"], mood: ["calm"] } });
  await administrator.patch("hue/lamp-3", { userTags: { room: ["hall"], mood: null } });
  await settle();
  expect(await administrator.get("hue/lamp-3:userTags")).toEqual({ room: ["hall"] });
});

test("only an administrator changes the user tags; the owner and other clients get not-allowed", async () => {
  await expectError(device.patch("hue/lamp-3", { userTags: { room: ["upstairs"] } }), "not-allowed");
  await expectError(owner.patch("hue/lamp-3", { userTags: { room: ["upstairs"] } }), "not-allowed");
  await settle();
  await expectError(administrator.get("hue/lamp-3:userTags"), "not-found");
});

test("the owner cannot remove or replace the user tags when it announces again", async () => {
  await administrator.patch("hue/lamp-3", { userTags: { room: ["upstairs"] } });
  await settle();
  owner.announce("lamp-3", { type: [light], tags: { room: ["hall"] } });
  await settle();
  expect(await administrator.get("hue/lamp-3:userTags")).toEqual({ room: ["upstairs"] });
  expect((await administrator.get("hue/lamp-3")).tags).toEqual({ room: ["hall"] });
});

test("a user tag is value-checked like an owner's tag: a list of texts for each tag", async () => {
  await expectError(administrator.patch("hue/lamp-3", { userTags: { room: "upstairs" as unknown as string[] } }), "invalid");
});

test("a query for a tag finds those of the owner and of the user, and one for a user tag only the latter", async () => {
  await administrator.patch("hue/lamp-3", { userTags: { room: ["upstairs"] } });
  await settle();
  const byUserTag = administrator.subscribe({ userTags: { room: "upstairs" } });
  await byUserTag.ready;
  await settle();
  expect(Object.keys(byUserTag.data)).toEqual(["hue/lamp-3"]);
  byUserTag.cancel();
  const byOwnerTag = administrator.subscribe({ tags: { room: "upstairs" } });
  await byOwnerTag.ready;
  await settle();
  expect(Object.keys(byOwnerTag.data)).toEqual(["hue/lamp-3"]);
  byOwnerTag.cancel();
  const byUserTagOfOwner = administrator.subscribe({ userTags: { room: "kitchen" } });
  await byUserTagOfOwner.ready;
  expect(Object.keys(byUserTagOfOwner.data)).toEqual([]);
  byUserTagOfOwner.cancel();
  // It still has the tag of the owner when the one of the user is gone.
  await administrator.patch("hue/lamp-3", { userTags: { room: ["kitchen"] } });
  await administrator.patch("hue/lamp-3", { userTags: { room: null } });
  const both = administrator.subscribe({ tags: { room: "kitchen" } });
  await both.ready;
  expect(Object.keys(both.data)).toEqual(["hue/lamp-3"]);
  both.cancel();
});

test("the user tags survive a restart of F1, also for an object that is not saved", async () => {
  await administrator.patch("hue/lamp-3", { userTags: { room: ["upstairs"] } });
  await settle();
  await hub.stop();
  hub = await startTestHub({ approveAll: false, file: join(folder, "saved.db") });
  administrator = await connectAdministrator(hub, "browser-2");
  const again = await hub.connect("hue", { secret: secretOf("hue") });
  again.announce("lamp-3", { type: [light], tags: { room: ["kitchen"] } });
  await settle();
  expect(await administrator.get("hue/lamp-3:userTags")).toEqual({ room: ["upstairs"] });
});

test("the configuration is kept when the owner announces again", async () => {
  await administrator.patch("hue/lamp-3", { config: { transition: 2 } });
  await settle();
  owner.announce("lamp-3", { type: [light], name: "Hall lamp" });
  await settle();
  expect(await administrator.get("hue/lamp-3:config")).toEqual({ transition: 2 });
});

test("a tag can have a name that every object of JavaScript knows, but not the one that cannot be a name", async () => {
  await administrator.patch("hue/lamp-3", { userTags: { constructor: ["Philips"] } });
  expect(await administrator.get("hue/lamp-3:userTags")).toEqual({ constructor: ["Philips"] } as never);
  await expectError(administrator.patch("hue/lamp-3", { userTags: JSON.parse('{"__proto__":["a"]}') }), "invalid");
});
