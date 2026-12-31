import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { connect, type Client, type LiveObject } from "@f1/sdk";
import { startServer, type Server } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";

const endings: (() => unknown)[] = [];
let dataFolder: string;
let server: Server;
let owner: Client;

beforeEach(async () => {
  dataFolder = await mkdtemp(`${tmpdir()}/f1-backup-`);
  endings.push(() => rm(dataFolder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 }));
});

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

async function start(options: Partial<Parameters<typeof startServer>[0]> = {}) {
  server = await startServer({ port: 0, plugins: [], dataFolder, times: { backupAfter: 10 }, ...options });
  endings.push(server.stop);
  owner = await connectApproved(server.address, dataFolder);
  endings.push(owner.close);
}

interface Shown {
  name: string;
  part: string;
  reason: string;
  ts: number;
  bytes: number;
}
const outputs = async () => ((await owner.get("f1/backup")) as LiveObject).outputs;
const backups = async () => (await outputs()).backups!.value as Shown[];
const problems = async () => (await outputs()).error!.value as string[];
const newKey = () => crypto.randomUUID() + crypto.randomUUID();
const call = (name: string, given: Record<string, string>, by = owner) => by.call(`f1/backup:calls.${name}`, given);
const codeOf = (work: Promise<unknown>) => work.then(() => "nothing", ({ code }) => code);

async function until(isTrue: () => Promise<boolean>) {
  while (!(await isTrue().catch(() => false))) await Bun.sleep(5);
}

/** Something that is saved, and that a test can tell the time by. */
const setTag = (text: string) => owner.patch("policy/numbers", { userTags: { tried: [text] } });
const tag = async () => ((await owner.get("policy/numbers")) as { userTags?: { tried?: string[] } }).userTags?.tried?.[0];

async function download(name: string, given: Record<string, string>): Promise<Response> {
  const key = newKey();
  await call(name, { ...given, key });
  return fetch(`${server.address}/backups/${key}`);
}

async function upload(content: Blob | string, name = "from-a-friend.sqlite"): Promise<Response> {
  const key = newKey();
  await call("prepareUpload", { key });
  return fetch(`${server.address}/backups/${key}?name=${encodeURIComponent(name)}`, { method: "POST", body: content });
}

test("a backup is made by itself when there is none from the last night, and only then", async () => {
  await start();
  await until(async () => (await backups()).length === 1);
  const [made] = await backups();
  expect(made).toMatchObject({ part: "framework1", reason: "nightly" });
  expect(made!.bytes).toBeGreaterThan(1000);
  expect(await readdir(`${dataFolder}/backups`)).toEqual([made!.name]);
  await Bun.sleep(100);
  expect(await backups()).toHaveLength(1);
});

test("the history is backed up when an administrator has said how many to keep, and the oldest are removed", async () => {
  for (const day of ["01", "02", "03"]) await Bun.write(`${dataFolder}/backups/framework1-2020-01-${day}-030000-nightly.sqlite`, "old");
  await start();
  await until(async () => (await backups()).length === 4);
  owner.announce("lamp", { type: ["lamp@1"], definition: { outputs: { on: { portType: "state", valueType: "boolean@1", recording: true } } }, outputs: { on: { value: true } } });
  await owner.patch("f1/backup", { config: { kept: 2, historyKept: 1 } });
  await until(async () => (await backups()).some(({ part }) => part === "history"));
  await until(async () => (await backups()).filter(({ part }) => part === "framework1").length === 2);
  expect(await readdir(`${dataFolder}/backups`)).toHaveLength(3);
});

test("a backup that cannot be made is told about, and another folder can be chosen", async () => {
  await Bun.write(`${dataFolder}/a-file`, "");
  await start({ backupFolder: `${dataFolder}/a-file/backups` });
  await until(async () => (await problems()).length > 0);
  expect((await problems())[0]).toContain("backup");
  expect((await outputs()).folder!.value).toContain("a-file");
  const told = owner.subscribe({ type: "notification@1" }, ["outputs"]);
  await until(async () => Object.keys(told.data).length > 0);
  expect(Object.values(told.data)[0]!.outputs).toMatchObject({ level: { value: "warning" }, to: { value: ["role:administrator"] }, title: { value: "There is a problem with the backups" } });
});

test("a backup and a new copy are downloaded, by an administrator and only once", async () => {
  await start();
  await until(async () => (await backups()).length === 1);
  const [{ name, bytes }] = (await backups()) as [Shown];
  const key = newKey();
  await call("prepareDownload", { backup: name, key });
  const response = await fetch(`${server.address}/backups/${key}`);
  expect(response.headers.get("content-disposition")).toBe(`attachment; filename="${name}"`);
  expect((await response.blob()).size).toBe(bytes);
  expect((await fetch(`${server.address}/backups/${key}`)).status).toBe(404);

  const copy = await download("prepareCopy", { part: "framework1" });
  expect(copy.headers.get("content-disposition")).toMatch(/filename="framework1-\d{4}-\d\d-\d\d-\d{6}-downloaded\.sqlite"/);
  expect(new TextDecoder().decode((await copy.bytes()).slice(0, 15))).toBe("SQLite format 3");
  expect(await backups()).toHaveLength(1);
  // It is not left on the disk of the server.
  await until(async () => (await readdir(`${dataFolder}/temporary`)).length === 0);

  expect(await codeOf(call("prepareDownload", { backup: "../framework1.sqlite", key: newKey() }))).toBe("not-found");
  expect(await codeOf(call("prepareCopy", { part: "framework1", key: "short" }))).toBe("invalid");
  expect((await fetch(`${server.address}/backups/${name}`)).status).toBe(404);
});

test("somebody who is not an administrator can do nothing with backups", async () => {
  await start();
  await until(async () => (await backups()).length === 1);
  const waiting = connect({ url: server.address.replace("http", "ws"), name: "guest", secret: "made-up" });
  await until(async () => (await owner.get("client/guest:outputs.waiting.value")) === true);
  await owner.call("client/guest:calls.approve", {});
  const guest = await waiting;
  endings.push(guest.close);
  const [{ name }] = (await backups()) as [Shown];
  for (const [call_, given] of [["prepareDownload", { backup: name }], ["prepareCopy", { part: "framework1" }], ["prepareUpload", {}], ["restore", { backup: name }]] as const) {
    expect(await codeOf(call(call_, call_ === "restore" ? given as Record<string, string> : { ...given, key: newKey() }, guest))).toBe("not-allowed");
  }
});

test("a backup is uploaded with the time when it was made, and something else is refused", async () => {
  await start();
  const copy = await (await download("prepareCopy", { part: "framework1" })).blob();
  expect((await upload(copy, "framework1-2026-12-20-030000-nightly (1).sqlite")).status).toBe(204);
  await until(async () => (await backups()).some(({ name }) => name === "framework1-2026-12-20-030000-uploaded.sqlite"));

  const refused = await upload("A letter");
  expect([refused.status, await refused.text()]).toEqual([400, expect.stringContaining("not a backup")]);
  expect((await backups()).filter(({ reason }) => reason === "uploaded")).toHaveLength(1);
  expect(await readdir(`${dataFolder}/temporary`)).toEqual([]);
});

test("a backup is put back at the same address, and how it was before can be put back too", async () => {
  await start();
  await setTag("first");
  await (await upload(await (await download("prepareCopy", { part: "framework1" })).blob(), "framework1-2026-12-20-030000-nightly.sqlite")).text();
  await setTag("second");
  const { address } = server;

  await call("restore", { backup: "framework1-2026-12-20-030000-uploaded.sqlite" });
  await until(async () => (await tag()) === "first");
  expect(server.address).toBe(address);
  // F1 answers before it has announced this object again.
  await until(async () => (await outputs()).restored?.value !== undefined);
  expect((await outputs()).restored!.value).toMatchObject({ name: "framework1-2026-12-20-030000-uploaded.sqlite", part: "framework1" });
  expect(await problems()).toEqual([]);

  const before = (await backups()).find(({ reason }) => reason === "before-restoring")!;
  await call("restore", { backup: before.name });
  await until(async () => (await tag()) === "second");
});

test("what a plugin has in the folder for it is in the backup, and is put back with the rest", async () => {
  const files = `${dataFolder}/plugin-files/audio`;
  await Bun.write(`${files}/backed-up/siren.wav`, "wee");
  await Bun.write(`${files}/backed-up/deep/bell.wav`, "ding");
  await Bun.write(`${files}/large-model.bin`, "large");
  await start();
  await setTag("first");
  await (await upload(await (await download("prepareCopy", { part: "framework1" })).blob(), "framework1-2026-12-20-030000-nightly.sqlite")).text();
  await Bun.write(`${files}/backed-up/siren.wav`, "woo");
  await Bun.write(`${files}/backed-up/later.wav`, "later");
  await rm(`${files}/backed-up/deep`, { recursive: true });
  await setTag("second");

  await call("restore", { backup: "framework1-2026-12-20-030000-uploaded.sqlite" });
  await until(async () => (await tag()) === "first");
  const now = async () => Promise.all((await readdir(`${files}/backed-up`, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => Bun.file(`${entry.parentPath}/${entry.name}`).text()));
  expect((await now()).toSorted()).toEqual(["ding", "wee"]);
  expect(await Bun.file(`${files}/large-model.bin`).text()).toBe("large");
  // It is put back once, and not at each start.
  await Bun.write(`${files}/backed-up/siren.wav`, "new");
  await server.stop();
  owner.close();
  await start();
  expect((await now()).toSorted()).toEqual(["ding", "new"]);
  const before = (await backups()).find(({ reason }) => reason === "before-restoring")!;
  await call("restore", { backup: before.name });
  await until(async () => (await tag()) === "second");
  expect((await now()).toSorted()).toEqual(["later", "woo"]);
});

test("only the history is put back from a backup of it", async () => {
  await start();
  const announce = (value: boolean) => owner.announce("lamp", { type: ["lamp@1"], definition: { outputs: { on: { portType: "state", valueType: "boolean@1", recording: true } } }, outputs: { on: { value } } });
  const lamp = announce(true);
  await setTag("first");
  await (await upload(await (await download("prepareCopy", { part: "history" })).blob(), "framework1-history-2026-12-20-030000-nightly.sqlite")).text();
  await setTag("second");
  await owner.call("f1/history:calls.delete", { target: "browser-1/lamp" });
  await call("restore", { backup: "framework1-history-2026-12-20-030000-uploaded.sqlite" });
  await until(async () => (await outputs()).restored?.value !== undefined);
  expect(await tag()).toBe("second");
  expect((await backups()).some(({ part, reason }) => part === "history" && reason === "before-restoring")).toBe(true);
  void lamp;
});

test("nothing is changed when a backup cannot be used, and F1 says why", async () => {
  await start();
  await setTag("now");
  await Bun.write(`${dataFolder}/backups/framework1-2026-12-19-030000-nightly.sqlite`, "damaged");
  await server.stop();
  owner.close();
  await start();
  await call("restore", { backup: "framework1-2026-12-19-030000-nightly.sqlite" });
  await until(async () => (await problems()).length > 0);
  expect((await problems())[0]).toContain("not a backup, or is damaged");
  expect((await outputs()).isRestoring!.value).toBe(false);
  expect(await tag()).toBe("now");
});
