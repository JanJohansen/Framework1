import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { Database } from "bun:sqlite";
import { createCoreDb, partIn, replaceSaved, restorePluginFiles, type CoreDb } from "@f1/core-db";

let folder: string;
const open: CoreDb[] = [];

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-copies-`);
});

afterEach(async () => {
  for (const coreDb of open.splice(0)) await coreDb.close();
  await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

function openAt(name: string): CoreDb {
  const coreDb = createCoreDb({ file: `${folder}/${name}.sqlite`, historyFile: `${folder}/${name}-history.sqlite` });
  open.push(coreDb);
  return coreDb;
}

async function close(coreDb: CoreDb) {
  open.splice(open.indexOf(coreDb), 1);
  await coreDb.close();
}

/** The policy is one that F1 makes at the start, and without it nothing is recorded. */
async function announce(coreDb: CoreDb, value: number) {
  await coreDb.set({ id: "type/recording-policy@1", from: "f1", data: { type: ["type@1"] } });
  const age = { valueType: "number@1", default: 30 };
  await coreDb.set({ id: "policy/numbers", from: "f1", data: { type: ["recording-policy@1"], definition: { config: { everyEntry: age, eachHour: age, eachDay: age } } } });
  await coreDb.set({ id: "flow/kitchen", from: "flow", data: { type: ["flow@1"], persist: true, definition: { outputs: { level: { portType: "state", valueType: "number@1", recording: true } } }, outputs: { level: { value } } } });
}
const levelIn = (coreDb: CoreDb) => coreDb.get("flow/kitchen:outputs.level.value");

test("a copy has everything, also a value that still waits to be saved, and what F1 keeps for itself", async () => {
  const coreDb = openAt("now");
  await announce(coreDb, 1);
  await coreDb.patch({ id: "flow/kitchen", from: "flow", data: { outputs: { level: { value: 2 } } } });
  await coreDb.savePrivate("secret/tablet", "hash");
  await coreDb.copySaved("framework1", `${folder}/copy.sqlite`);

  await announce(coreDb, 3);
  const copy = openAt("copy");
  expect(await levelIn(copy)).toBe(2);
  expect(await copy.getPrivate("secret/tablet")).toBe("hash");
  expect(await levelIn(coreDb)).toBe(3);
});

test("the history is copied on its own, also what was recorded just now", async () => {
  const coreDb = openAt("now");
  await announce(coreDb, 7);
  await coreDb.copySaved("history", `${folder}/copy-history.sqlite`);
  const { entries } = await openAt("copy").history("flow/kitchen:outputs.level", { from: 0, to: Date.now() + 1000 });
  expect(entries.some((entry) => "value" in entry && entry.value === 7)).toBe(true);
});

test("there is no copy of a history when nothing has been recorded, nor of what is only in memory", async () => {
  const coreDb = openAt("now");
  expect(await coreDb.copySaved("history", `${folder}/copy.sqlite`).catch(({ code }) => code)).toBe("not-found");
  const inMemory = createCoreDb();
  open.push(inMemory);
  expect(await inMemory.copySaved("framework1", `${folder}/copy.sqlite`).catch(({ code }) => code)).toBe("not-found");
  expect(existsSync(`${folder}/copy.sqlite`)).toBe(false);
});

test("a copy that fails leaves nothing behind and says why", async () => {
  const coreDb = openAt("now");
  expect(await coreDb.copySaved("framework1", `${folder}/missing/copy.sqlite`).catch(({ code }) => code)).toBe("failed");
});

test("what a file has in it can be told, and one that is something else or is damaged is refused", async () => {
  const coreDb = openAt("now");
  await announce(coreDb, 1);
  await coreDb.copySaved("framework1", `${folder}/a.sqlite`);
  await coreDb.copySaved("history", `${folder}/b.sqlite`);
  expect(await partIn(`${folder}/a.sqlite`)).toBe("framework1");
  expect(await partIn(`${folder}/b.sqlite`)).toBe("history");

  await Bun.write(`${folder}/c.sqlite`, "This is a letter, and not a backup at all");
  const { Database } = await import("bun:sqlite");
  const other = new Database(`${folder}/d.sqlite`);
  other.run("CREATE TABLE recipes (name TEXT)");
  other.close();
  const bytes = new Uint8Array(await Bun.file(`${folder}/a.sqlite`).arrayBuffer());
  await Bun.write(`${folder}/e.sqlite`, bytes.slice(0, bytes.length / 2));
  for (const name of ["c", "d", "e"]) expect(await partIn(`${folder}/${name}.sqlite`).catch(({ code, message }) => [code, message])).toEqual(["invalid", expect.stringContaining("backup")]);
});

test("a copy replaces what is saved, and nothing that was saved later is left", async () => {
  const coreDb = openAt("now");
  await announce(coreDb, 1);
  await coreDb.copySaved("framework1", `${folder}/copy.sqlite`);
  await announce(coreDb, 2);
  await coreDb.set({ id: "flow/later", from: "flow", data: { type: ["flow@1"], persist: true } });
  await close(coreDb);

  replaceSaved(`${folder}/now.sqlite`, `${folder}/copy.sqlite`);
  const again = openAt("now");
  expect(await levelIn(again)).toBe(1);
  expect(await again.get("flow/later")).toBeUndefined();
});

test("a backup from somewhere else writes nothing outside the folders of the plugins", async () => {
  for (const path of ["../stolen/backed-up/x", "audio/backed-up/../../x", "audio/models/x", "audio/backed-up/C:\\x", "x"]) {
    const file = `${folder}/${crypto.randomUUID()}.sqlite`;
    const database = new Database(file);
    database.run("CREATE TABLE plugin_files (path TEXT PRIMARY KEY, content BLOB NOT NULL) STRICT");
    database.query("INSERT INTO plugin_files VALUES (?, ?)").run(path, new Uint8Array(1));
    database.close();
    await expect(restorePluginFiles(file, `${folder}/plugin-files`)).rejects.toThrow("is not a file of a plugin");
    // It is refused already when it is uploaded.
    await expect(partIn(file)).rejects.toThrow("is not a file of a plugin");
    expect(existsSync(`${folder}/plugin-files`)).toBe(false);
  }
});
