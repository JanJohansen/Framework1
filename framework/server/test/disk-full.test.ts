import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { startBackups, startHub } from "@f1/core";
import { createCoreDb, isDiskFull } from "@f1/core-db";
import { connect, notification, type Client, type LiveObject, type LoggedNotification } from "@f1/sdk";
import { diskFullCode, keepRunning } from "../src/keep-running.ts";
import { openLogFile } from "../src/log-file.ts";
import { startServer, type Server } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";

let folder: string;
let free: number;
let cannotSave: boolean;
const endings: (() => unknown)[] = [];
beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-disk-full-`);
  free = 50e9;
  cannotSave = false;
});
afterEach(async () => {
  cannotSave = false;
  for (const end of endings.splice(0).reverse()) await end();
  await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});

const disk = {
  freeBytes: async () => free,
  beforeSaving() {
    if (cannotSave) throw Object.assign(new Error("no space left on device"), { code: "ENOSPC" });
  },
};
async function start(): Promise<Server> {
  const server = await startServer({ port: 0, plugins: [], dataFolder: `${folder}/data`, disk, times: { lookAtDiskEvery: 5 } });
  let stopped: Promise<void> | undefined;
  const stop = () => (stopped ??= server.stop());
  endings.push(() => stop().catch(() => {}));
  return { ...server, stop };
}
async function connectOwner(server: Server): Promise<Client> {
  const owner = await connectApproved(server.address, `${folder}/data`);
  endings.push(owner.close);
  return owner;
}
async function until(isTrue: () => Promise<boolean>) {
  while (!(await isTrue())) await Bun.sleep(5);
}
const outputsOf = async (client: Client, id: string) => ((await client.get(id)) as LiveObject).outputs;
const isFull = async (client: Client) => (await outputsOf(client, "f1/disk")).isFull!.value === true;
/** The titles of the current notifications, each with "!" when its cause is over. */
async function titles(client: Client): Promise<string[]> {
  const ids = Object.keys(await client.get({ type: notification.name }));
  const all = await Promise.all(ids.map((id) => outputsOf(client, id).catch(() => undefined)));
  return all.flatMap((outputs) => (outputs ? [`${outputs.title!.value}${outputs.endedAt?.value ? "!" : ""}`] : [])).sort();
}
const messageOf = (work: Promise<unknown>) => work.then(() => "nothing", ({ message }) => message);
const refusal = "The disk is full, so the change was not saved";
const full = "The disk is full";
const low = "Less than 1 GB is free on the disk";

test("administrators are notified below 1 GB, until there is more than 1.5 GB", async () => {
  const owner = await connectOwner(await start());
  expect((await outputsOf(owner, "f1/disk")).free!.value).toBe(50);
  free = 0.9e9;
  await until(async () => (await titles(owner)).includes(low));
  expect(await isFull(owner)).toBe(false);
  free = 1.4e9;
  await until(async () => (await outputsOf(owner, "f1/disk")).free!.value === 1.4);
  expect(await titles(owner)).toEqual([low]);
  free = 1.6e9;
  await until(async () => (await titles(owner)).length === 0);
});

test("while the disk is full, F1 goes on, says so, and lets clients connect. Everything works again by itself", async () => {
  const server = await start();
  const owner = await connectOwner(server);
  const tag = (client: Client) => client.patch("policy/numbers", { userTags: { room: ["attic"] } });
  cannotSave = true;
  expect(await messageOf(tag(owner))).toBe(refusal);
  await until(() => isFull(owner));
  // The notification is shown although it cannot be saved.
  await until(async () => (await titles(owner)).includes(full));

  // The same browser opens the page again, which F1 notes on its object.
  owner.close();
  const again = await connect({ url: server.address.replace("http", "ws"), name: "browser-1", secret: "made-up" });
  endings.push(again.close);
  expect(await isFull(again)).toBe(true);

  cannotSave = false;
  await until(async () => !(await isFull(again)));
  await tag(again);
  // It is an alarm, so somebody has to acknowledge it.
  await until(async () => (await titles(again)).includes(`${full}!`));
});

test("all notifications are shown while the disk is full, can be closed, and are saved when there is space", async () => {
  const first = await start();
  const owner = await connectOwner(first);
  owner.announce("water", { type: ["notification-source@1"], name: "Water" });
  await owner.get("browser-1/water");
  const show = (key: string, title: string) => owner.call("f1/notifications:calls.show", { source: "browser-1/water", key, title, level: "warning" }) as Promise<string>;
  const end = (key: string) => owner.call("f1/notifications:calls.end", { source: "browser-1/water", key });
  const logged = async () => ((await owner.call("f1/notifications:calls.log")) as LoggedNotification[]).map(({ title }) => title).sort();
  cannotSave = true;
  free = 0;
  await until(async () => (await titles(owner)).includes(full));
  const kitchen = await show("kitchen", "Leak in the kitchen");
  await show("bathroom", "Leak in the bathroom");
  await show("cellar", "Leak in the cellar");
  // That there is less than 1 GB says nothing new then.
  expect(await titles(owner)).toEqual(["Leak in the bathroom", "Leak in the cellar", "Leak in the kitchen", full]);
  await owner.call("f1/notifications:calls.close", { id: kitchen });
  await end("cellar");
  expect(await titles(owner)).toEqual(["Leak in the bathroom", full]);
  expect(await logged()).toEqual(["Leak in the cellar", "Leak in the kitchen"]);

  cannotSave = false;
  free = 50e9;
  await until(async () => (await titles(owner)).includes(`${full}!`));
  owner.close();
  await first.stop();
  const again = await connectOwner(await start());
  expect(await titles(again)).toEqual(["Leak in the bathroom", `${full}!`]);
  expect(((await again.call("f1/notifications:calls.log")) as LoggedNotification[]).map(({ title }) => title).sort()).toEqual(["Leak in the cellar", "Leak in the kitchen"]);
});

test("a source has no more notifications while the disk is full than otherwise", async () => {
  const owner = await connectOwner(await start());
  owner.announce("water", { type: ["notification-source@1"], name: "Water" });
  await owner.get("browser-1/water");
  cannotSave = true;
  const show = () => owner.call("f1/notifications:calls.show", { source: "browser-1/water", title: "Leak" });
  await Promise.all(Array.from({ length: 100 }, show));
  expect(await messageOf(show())).toContain("has 100 notifications already");
});

test("F1 does not start when nothing can be saved, and starts when it can", async () => {
  cannotSave = true;
  expect(isDiskFull(await start().then(() => undefined, (error) => error))).toBe(true);
  cannotSave = false;
  await start();
});

test("F1 can be stopped while the disk is full", async () => {
  const server = await start();
  await connectOwner(server);
  cannotSave = true;
  await server.stop().catch((error) => expect(isDiskFull(error)).toBe(true));
  cannotSave = false;
  await start();
});

test("F1 runs without backups when their temporary folder cannot be made, and they work again by themselves", async () => {
  // A file where a folder should be.
  await writeFile(`${folder}/blocked`, "");
  const coreDb = createCoreDb({ file: `${folder}/saved.sqlite` });
  const hub = startHub({ coreDb, port: 0 });
  const backups = await startBackups({ hub, coreDb, folder: `${folder}/backups`, temporaryFolder: `${folder}/blocked/temporary`, restartWith() {}, times: { backupAfter: 5 } });
  endings.push(() => coreDb.close(), hub.stop, backups.stop);
  const problems = async () => ((await hub.get("f1/backup")) as LiveObject).outputs.error!.value as string[];
  expect(await problems()).toHaveLength(1);
  expect((await problems())[0]).toStartWith("Backups cannot be made, downloaded, uploaded or restored.");
  await rm(`${folder}/blocked`);
  await mkdir(`${folder}/blocked`);
  await until(async () => (await problems()).length === 0);
});

test("the supervisor starts F1 again when there is space, and not before", async () => {
  await writeFile(`${folder}/f1.ts`, `import { appendFileSync, existsSync } from "node:fs";
    appendFileSync(${JSON.stringify(`${folder}/starts.txt`)}, "start\\n");
    process.exit(existsSync(${JSON.stringify(`${folder}/space`)}) ? 0 : ${diskFullCode});`);
  let looks = 0;
  const hasSpace = async () => {
    if (++looks < 3) return false;
    await writeFile(`${folder}/space`, "");
    return true;
  };
  expect(await keepRunning(`${folder}/f1.ts`, [], undefined, { hasSpace, lookForSpaceEvery: 1 }).ended).toBe(0);
  expect(looks).toBe(3);
  expect(await readFile(`${folder}/starts.txt`, "utf8")).toBe("start\nstart\n");
});

test("the supervisor can be stopped while it waits for space", async () => {
  await writeFile(`${folder}/f1.ts`, `process.exit(${diskFullCode});`);
  const looked = Promise.withResolvers<void>();
  const running = keepRunning(`${folder}/f1.ts`, [], undefined, { hasSpace: async () => (looked.resolve(), false), lookForSpaceEvery: 1 });
  await looked.promise;
  running.stop();
  expect(await running.ended).toBe(0);
});

test("the log is saved in its file again after a failure, with what was missing", async () => {
  // A file where a folder should be.
  await writeFile(`${folder}/log`, "");
  let time = 0;
  const file = `${folder}/log/f1.jsonl`;
  const log = openLogFile(file, 10, () => time);
  const add = (text: string) => log.add({ ts: 1, source: "f1/app", isError: false, text });
  add("one");
  await rm(`${folder}/log`);
  add("two");
  expect(await Bun.file(file).exists()).toBe(false);
  time = 60_000;
  add("three");
  add("four");
  expect(openLogFile(file, 10).latest().map(({ text }) => text)).toEqual(["one", "two", "three", "four"]);
});
