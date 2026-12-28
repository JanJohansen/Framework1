import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { notification, notificationsFrom, type Client, type EarlierNotification } from "@f1/sdk";
import { startTestHub, type TestHub } from "../src/index.ts";

let folder: string;
let hub: TestHub;
let sender: Client;
let administrator: Client;

/** A hub that asks for approval, so that it knows who is an administrator. The sender is a plugin, which is none. */
async function start() {
  hub = await startTestHub({ approveAll: false, file: `${folder}/saved.sqlite`, plugins: ["home"], pluginSecret: "made-up" });
  administrator = await hub.connect("owner", { secret: "owner", onWaiting: async (_, enter) => enter(await hub.createAdministratorCode()) });
  sender = await hub.connect("home", { secret: "made-up" });
  notificationsFrom(sender, "batteries", { name: "Low batteries" });
}
/** A client that is approved and no administrator. */
async function connectGuest() {
  const waiting = hub.connect("guest", { secret: "guest", onWaiting: () => void administrator.call("client/guest:calls.approve", {}) });
  return waiting;
}

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-notifications-`);
  await start();
});
afterEach(async () => {
  await hub.stop();
  await rm(folder, { recursive: true, force: true });
});

const show = (given: Record<string, unknown> = {}, client = sender) => client.call("f1/notifications:calls.show", { source: "home/batteries", key: "door", title: "The door has a low battery", level: "warning", ...given });
const end = (given: Record<string, unknown> = { key: "door" }) => sender.call("f1/notifications:calls.end", { source: "home/batteries", ...given });
const close = (id: string, client = administrator) => client.call("f1/notifications:calls.close", { id });
const earlier = async (client = administrator) => (await client.call("f1/notifications:calls.earlier")) as EarlierNotification[];
/** What is current, by the titles. */
async function current() {
  const ids = Object.keys(await administrator.get({ type: notification.name }));
  const all = await Promise.all(ids.map(async (id) => ({ id, outputs: ((await administrator.get(id)) as { outputs: Record<string, { value?: unknown }> }).outputs })));
  return all.map(({ id, outputs }) => ({ id, ...Object.fromEntries(Object.entries(outputs).map(([name, { value }]) => [name, value])) })) as { id: string; title: string; level: string; to: string[]; endedAt?: number }[];
}

test("a notification is an object until its cause is gone, and is then among the earlier ones", async () => {
  await show({ about: "home/door", leadsTo: "#/explorer/home/door" });
  expect(await current()).toMatchObject([{ title: "The door has a low battery", level: "warning", to: ["role:everybody"], source: "home/batteries", about: "home/door", leadsTo: "#/explorer/home/door" }]);
  expect(((await administrator.get("f1/notifications")) as any).outputs).toMatchObject({ alarms: { value: 0 }, warnings: { value: 1 }, information: { value: 0 } });
  await end();
  expect(await current()).toEqual([]);
  expect(await earlier()).toMatchObject([{ title: "The door has a low battery", sourceName: "Low batteries", endedAt: expect.any(Number) }]);
});

test("the same key changes a notification, and one without a key is a new one each time", async () => {
  await show();
  await show({ title: "The door is at 5 %" });
  expect(await current()).toMatchObject([{ title: "The door is at 5 %" }]);
  await show({ key: undefined, title: "Rang" });
  await show({ key: undefined, title: "Rang" });
  expect(await current()).toHaveLength(3);
});

test("an alarm stays when its cause is gone, until somebody acknowledges it", async () => {
  await show({ level: "alarm" });
  await end();
  const [alarm] = await current();
  expect(alarm).toMatchObject({ level: "alarm", endedAt: expect.any(Number) });
  await close(alarm!.id);
  expect(await current()).toEqual([]);
  expect(await earlier()).toMatchObject([{ closedBy: "owner", closedAt: expect.any(Number), endedAt: expect.any(Number) }]);
});

test("what is closed stays closed until its cause has been gone, unless it becomes more serious", async () => {
  await show();
  await close((await current())[0]!.id);
  await show({ title: "Still low" });
  expect(await current()).toEqual([]);
  expect((await earlier())[0]!.isOngoing).toBe(true);
  await show({ level: "alarm" });
  expect(await current()).toMatchObject([{ level: "alarm" }]);
  await close((await current())[0]!.id);
  await end();
  expect((await earlier()).some(({ isOngoing }) => isOngoing)).toBe(false);
  await show();
  expect(await current()).toHaveLength(1);
});

test("all of it is there after a restart", async () => {
  await show();
  await show({ key: "window", title: "The window has a low battery" });
  const [door] = await current();
  await close(door!.id);
  await hub.stop();
  await start();
  expect(await current()).toMatchObject([{ title: "The window has a low battery" }]);
  await show();
  expect(await current()).toHaveLength(1);
  expect(await earlier()).toMatchObject([{ closedBy: "owner" }]);
});

test("only an administrator closes or reads earlier ones of what is for administrators", async () => {
  await show({ to: ["role:administrator"] });
  const guest = await connectGuest();
  const { id } = (await current())[0]!;
  await expect(close(id, guest)).rejects.toMatchObject({ code: "not-allowed" });
  await close(id);
  expect(await earlier(guest)).toEqual([]);
  expect(await earlier()).toHaveLength(1);
  await show({ key: "all" });
  await close((await current())[0]!.id, guest);
  expect(await earlier(guest)).toHaveLength(1);
});

test("a client uses only its own sources, and what cannot be shown is refused", async () => {
  await expect(show({}, administrator)).rejects.toMatchObject({ code: "not-allowed" });
  await expect(show({ source: "home/other" })).rejects.toMatchObject({ code: "not-found" });
  await expect(show({ level: "panic" })).rejects.toMatchObject({ code: "invalid" });
  await expect(show({ leadsTo: "javascript:alert(1)" })).rejects.toMatchObject({ code: "invalid" });
  await expect(show({ to: ["everybody"] })).rejects.toMatchObject({ code: "invalid" });
  await expect(show({ title: " " })).rejects.toMatchObject({ code: "invalid" });
});

test("an administrator chooses the level and who gets it, and can disable the source", async () => {
  await show();
  await administrator.patch("home/batteries", { config: { level: "information", to: "administrators" } });
  expect(await current()).toMatchObject([{ level: "information", to: ["role:administrator"] }]);
  await administrator.patch("home/batteries", { config: { level: null, to: null } });
  expect(await current()).toMatchObject([{ level: "warning", to: ["role:everybody"] }]);
  await administrator.patch("home/batteries", { config: { enabled: false } });
  expect(await current()).toEqual([]);
  await show();
  expect(await current()).toEqual([]);
});

test("without a key, everything that a source has going on ends", async () => {
  await show();
  await show({ key: "window" });
  await end({});
  expect(await current()).toEqual([]);
});

test("a source cannot fill the page without end", async () => {
  await Promise.all(Array.from({ length: 100 }, () => show({ key: undefined })));
  await expect(show({ key: undefined })).rejects.toMatchObject({ code: "conflict" });
});
