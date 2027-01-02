import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createCoreDb } from "@f1/core-db";
import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub, type TestHubOptions } from "@f1/test-hub";
import { connectAdministrator, outputsOf, secretOf, startWaiting } from "./approving.ts";
import { expectError } from "./helpers.ts";

// Each client has a role, which is an object that an administrator can change.
let folder: string;
let hub: TestHub;
let administrator: Client;
const start = (options: TestHubOptions = {}) => startTestHub({ approveAll: false, file: `${folder}/saved.sqlite`, plugins: ["hue"], pluginSecret: secretOf("hue"), ...options });

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-roles-`);
  hub = await start();
  administrator = await connectAdministrator(hub, "browser-1");
});
afterEach(async () => {
  await hub.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
});

async function connectOther(name: string, given = {}): Promise<Client> {
  const { connected } = await startWaiting(hub, name);
  await administrator.call(`client/${name}:calls.approve`, given);
  return connected;
}
const roleOf = async (name: string) => (await outputsOf(administrator, `client/${name}`)).role;
const change = (role: string, rules: object) => administrator.call(`role/${role}:calls.change`, rules as never);
const add = (name: string, copyOf?: string) => administrator.call("f1/roles:calls.add", { name, ...(copyOf && { copyOf }) }) as Promise<string>;

test("F1 comes with five roles, and the administrator has one of them", async () => {
  const ids = Object.keys(await administrator.get({ type: "role@1" })).sort();
  expect(ids).toEqual(["role/administrator", "role/agent", "role/developer", "role/guest", "role/plugin"]);
  expect(await outputsOf(administrator, "role/guest")).toMatchObject({ baseLevel: "use", typeRules: [{ type: "plugin", level: "read" }], tagRules: [{ tag: "protected", level: "read" }], isBuiltIn: true, isEdited: false });
  expect(await roleOf("browser-1")).toBe("role/administrator");
});

test("the role is chosen when a client is approved, and can be changed later", async () => {
  await connectOther("tablet");
  const phone = await connectOther("phone", { role: "role/developer" });
  await hub.connect("hue", { secret: secretOf("hue") });
  expect([await roleOf("tablet"), await roleOf("phone"), await roleOf("hue")]).toEqual(["role/guest", "role/developer", "role/plugin"]);
  await expectError(phone.call("client/tablet:calls.setRole", { role: "role/developer" }), "not-allowed");
  await administrator.call("client/tablet:calls.setRole", { role: "role/developer" });
  expect(await roleOf("tablet")).toBe("role/developer");
  await expectError(administrator.call("client/tablet:calls.setRole", { role: "role/nobody" }), "not-found");
  await expectError(administrator.call("client/tablet:calls.setRole", { role: "client/phone" }), "not-found");
  await startWaiting(hub, "new");
  await expectError(administrator.call("client/new:calls.approve", { role: "role/nobody" }), "not-found");
  expect((await outputsOf(administrator, "client/new")).waiting).toBe(true);
});

test("a program that knows only the output administrator gets the same access as before", async () => {
  await connectOther("phone", { administrator: true });
  expect(await outputsOf(administrator, "client/phone")).toMatchObject({ role: "role/administrator", administrator: true });
  await administrator.call("client/phone:calls.setAdministrator", { value: false });
  expect(await outputsOf(administrator, "client/phone")).toMatchObject({ role: "role/guest", administrator: false });
  await administrator.call("client/phone:calls.setRole", { role: "role/developer" });
  expect((await outputsOf(administrator, "client/phone")).administrator).toBe(false);
  // One that is no administrator keeps the role that it has.
  await administrator.call("client/phone:calls.setAdministrator", { value: false });
  expect(await roleOf("phone")).toBe("role/developer");
});

test("the last administrator cannot get another role, and the role Administrator stays as it is", async () => {
  expect(await expectError(administrator.call("client/browser-1:calls.setRole", { role: "role/guest" }), "conflict")).toContain("last administrator");
  for (const [call, given] of [["change", { baseLevel: "read" }], ["rename", { name: "Boss" }], ["remove", undefined]] as const) {
    await expectError(administrator.call(`role/administrator:calls.${call}`, given as never), "conflict");
  }
  expect(await administrator.get("role/administrator:calls")).toEqual({});
});

test("an administrator adds, copies, renames, changes and removes roles", async () => {
  const empty = await add("Guest room tablet");
  expect(empty).toBe("role/guest-room-tablet");
  expect(await outputsOf(administrator, empty)).toMatchObject({ baseLevel: "read", typeRules: [], tagRules: [], objectRules: [], followsLinks: false });
  const copy = await add("Guest Room Tablet 2", "role/guest");
  expect(await outputsOf(administrator, copy)).toMatchObject({ baseLevel: "use", tagRules: [{ tag: "protected", level: "read" }], isBuiltIn: false });
  await expectError(add("GUEST"), "conflict");
  await expectError(add(" "), "invalid");
  await administrator.call(`${copy}:calls.rename`, { name: "Cellar" });
  expect(((await administrator.get(copy)) as LiveObject).name).toBe("Cellar");
  await change("guest-room-tablet", { tagRules: [{ tag: "room", value: "Guest room", level: "use", more: 1 }], typeRules: [{ type: "flow.flow@1", level: "none" }] });
  expect(await outputsOf(administrator, empty)).toMatchObject({ baseLevel: "read", tagRules: [{ tag: "room", value: "Guest room", level: "use" }], typeRules: [{ type: "flow.flow", level: "none" }] });

  const tablet = await connectOther("tablet", { role: empty });
  expect(await expectError(administrator.call(`${empty}:calls.remove`), "conflict")).toContain("tablet");
  await expectError(tablet.call(`${empty}:calls.change`, { baseLevel: "administer" }), "not-allowed");
  await administrator.call("client/tablet:calls.setRole", { role: "role/guest" });
  await administrator.call(`${empty}:calls.remove`);
  await expectError(administrator.get(empty), "not-found");
  await expectError(administrator.call("role/guest:calls.remove"), "conflict");
});

test("rules with the wrong form are refused, and nothing is changed", async () => {
  for (const wrong of [{ baseLevel: "all" }, { typeRules: [{ type: "", level: "use" }] }, { typeRules: [{ type: "lamp", level: "all" }] }, { tagRules: [{ level: "use" }] }, { objectRules: [{ object: "lamp", level: "use" }] }, { objectRules: "none" }]) {
    await expectError(change("guest", { followsLinks: true, ...wrong }), "invalid");
  }
  expect(await outputsOf(administrator, "role/guest")).toMatchObject({ isEdited: false, followsLinks: false });
});

test("what an administrator has changed survives a restart, and other roles follow the app", async () => {
  await change("guest", { baseLevel: "read" });
  const own = await add("Mine", "role/guest");
  await hub.stop();
  hub = await start({ access: { rules: { guest: { objectRules: [{ object: "plugin/hue", level: "use" }] }, developer: { typeRules: [{ type: "hue.bridge", level: "read" }] } } } });
  administrator = await hub.connect("browser-1", { secret: secretOf("browser-1") });
  expect(await outputsOf(administrator, "role/guest")).toMatchObject({ baseLevel: "read", objectRules: [], isEdited: true });
  expect(await outputsOf(administrator, own)).toMatchObject({ baseLevel: "read" });
  expect((await outputsOf(administrator, "role/developer")).typeRules).toContainEqual({ type: "hue.bridge", level: "read" });
});

test("when F1 gets roles, administrators stay, AI agents become agents, and all others become guests", async () => {
  await connectOther("phone");
  await connectOther("claude", { administrator: true });
  await hub.connect("hue", { secret: secretOf("hue") }).then((hue) => hue.announce("claude", { type: ["hue.agent@1"], persist: true, tags: { client: ["client/claude"] } }));
  await administrator.get("hue/claude");
  await hub.stop();
  // As the file was before there were roles.
  const coreDb = createCoreDb({ file: `${folder}/saved.sqlite` });
  for (const name of ["browser-1", "phone", "claude", "hue"]) await coreDb.patch({ id: `client/${name}`, data: { outputs: { role: null } }, from: "f1" }).catch(() => {});
  await coreDb.close();

  hub = await start({ access: { agents: "hue.agent@1" } });
  administrator = await hub.connect("browser-1", { secret: secretOf("browser-1") });
  await hub.connect("hue", { secret: secretOf("hue") });
  expect([await roleOf("browser-1"), await roleOf("phone"), await roleOf("claude"), await roleOf("hue")]).toEqual(["role/administrator", "role/guest", "role/agent", "role/plugin"]);
  expect((await outputsOf(administrator, "client/claude")).administrator).toBe(false);
});
