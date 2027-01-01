import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createCoreDb, DiskFullError, isDiskFull, type CoreDb } from "../src/index.ts";

let folder: string;
let coreDb: CoreDb;
let isFull = false;
let told = 0;

/** What SQLite itself throws when there is no more room, since a file of this size may not grow. */
function throwAsSqlite(): never {
  const database = new Database(":memory:");
  database.run("PRAGMA max_page_count = 2");
  database.run("CREATE TABLE a (b)");
  while (true) database.run("INSERT INTO a VALUES (randomblob(3000))");
}
const open = () => createCoreDb({ file: `${folder}/saved.sqlite`, beforeSaving: () => void (isFull && throwAsSqlite()), onDiskFull: () => void told++ });

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-disk-full-`);
  isFull = false;
  told = 0;
  coreDb = open();
  await coreDb.set({ id: "flow/one", data: { type: ["flow@1"], name: "One", persist: true, outputs: { count: { value: 1 } } }, from: "flow" });
});
afterEach(async () => {
  isFull = false;
  await coreDb.close();
  await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});
const reasonOf = (work: Promise<unknown>) => work.then(() => "nothing", (error) => (error instanceof DiskFullError ? error.message : error));
const refusal = "The disk is full, so the change was not saved";

test("the errors of SQLite and of the file system are recognized, and others are not", () => {
  expect(isDiskFull(Object.assign(new Error("no space left on device"), { code: "ENOSPC" }))).toBe(true);
  expect(isDiskFull(new DiskFullError())).toBe(true);
  try {
    throwAsSqlite();
  } catch (error) {
    expect(isDiskFull(error)).toBe(true);
  }
  expect(isDiskFull(Object.assign(new Error("no such file"), { code: "ENOENT" }))).toBe(false);
  expect(isDiskFull(undefined)).toBe(false);
});

test("a change that cannot be saved is refused, and nothing of it is left", async () => {
  isFull = true;
  const changes: (() => Promise<unknown>)[] = [
    () => coreDb.patch({ id: "flow/one", data: { name: "Two" }, from: "flow" }),
    () => coreDb.set({ id: "flow/two", data: { type: ["flow@1"], persist: true }, from: "flow" }),
    () => coreDb.configure({ id: "flow/one", data: { level: 3 } }),
    () => coreDb.tagAsUser({ id: "flow/one", data: { room: ["attic"] } }),
    () => coreDb.chooseRecording({ id: "flow/one", data: { all: true } }),
    () => coreDb.savePrivate("secret", "hash"),
    () => coreDb.trySaving(),
  ];
  for (const change of changes) expect(await reasonOf(change())).toBe(refusal);
  expect(told).toBe(changes.length);
  isFull = false;
  await coreDb.trySaving();
  // Also what it holds besides the object, which is put on it when it is announced again.
  await coreDb.set({ id: "flow/one", data: { type: ["flow@1"], name: "One", persist: true }, from: "flow" });
  expect(await coreDb.configForOwner("flow/one")).toBeUndefined();
  const object = (await coreDb.get("flow/one")) as Record<string, unknown>;
  expect(object.name).toBe("One");
  for (const part of ["config", "userTags", "recording"]) expect(object[part]).toBeUndefined();
  expect(await coreDb.get("flow/two")).toBeUndefined();
  expect(await coreDb.getPrivate("secret")).toBeUndefined();
});

test("values go on while the disk is full, and so does what may wait. They are saved when there is space", async () => {
  await coreDb.set({ id: "f1/door", data: { type: ["door@1"], persist: true }, from: "f1" });
  isFull = true;
  await coreDb.patch({ id: "flow/one", data: { outputs: { count: { value: 2 } } }, from: "flow" });
  await coreDb.patch({ id: "f1/door", data: { outputs: { opened: { value: 5 } } }, from: "f1", mayWait: true });
  expect(await coreDb.get("flow/one:outputs.count.value")).toBe(2);
  expect(await coreDb.get("f1/door:outputs.opened.value")).toBe(5);
  isFull = false;
  await coreDb.close();
  coreDb = open();
  expect(await coreDb.get("flow/one:outputs.count.value")).toBe(2);
  expect(await coreDb.get("f1/door:outputs.opened.value")).toBe(5);
});

test("it is closed also when the last values cannot be saved, and says so", async () => {
  isFull = true;
  await coreDb.patch({ id: "flow/one", data: { outputs: { count: { value: 2 } } }, from: "flow" });
  expect(await reasonOf(coreDb.close())).toBe(refusal);
  isFull = false;
  // Windows would refuse it if somebody still had the file open.
  await rm(`${folder}/saved.sqlite`);
  coreDb = open();
});
