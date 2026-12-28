import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { backupName, createBackupFolder, lastNight, readBackupName, timeIn } from "../src/backup-folder.ts";

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-backup-folder-`);
});

afterEach(() => rm(folder, { recursive: true, force: true }));

const write = (name: string) => Bun.write(`${folder}/${name}`, "made up");
const time = (day: number, hour = 3) => new Date(2026, 11, day, hour).getTime();

test("a backup is made for the latest 03:00 that has been", () => {
  expect(lastNight(time(26, 2))).toBe(time(25));
  expect(lastNight(time(26, 3))).toBe(time(26));
  expect(lastNight(time(26, 23))).toBe(time(26));
});

test("a name says what a backup is, and a name that F1 has not given says nothing", () => {
  expect(readBackupName("framework1-2026-12-26-030000-nightly.sqlite")).toEqual({ part: "framework1", reason: "nightly", ts: time(26) });
  const history = { part: "history", reason: "before-restoring", ts: new Date(2026, 11, 26, 14, 15, 2).getTime() } as const;
  expect(readBackupName("framework1-history-2026-12-26-141502-before-restoring.sqlite")).toEqual(history);
  expect(backupName("history", "before-restoring", history.ts)).toBe("framework1-history-2026-12-26-141502-before-restoring.sqlite");
  // As it was called until 2026-12-28.
  expect(readBackupName("history-2026-12-26-141502-before-restoring.sqlite")).toEqual(history);
  expect(timeIn("framework1-history-2026-12-26-030000-downloaded (1).sqlite")).toBe(time(26));
  expect(timeIn("history-2026-12-26-030000-downloaded.sqlite")).toBe(time(26));
  for (const name of ["framework1-2026-12-24-before-5.5-08.sqlite", "framework1-2026-12-26-030000-nightly.sqlite.part", "../framework1-2026-12-26-030000-nightly.sqlite", "framework1-2026-13-45-996000-nightly.sqlite"]) {
    expect(readBackupName(name)).toBeUndefined();
  }
});

test("the latest are kept for each part and reason, and other files are never touched", async () => {
  for (const day of [20, 21, 22]) for (const part of ["framework1", "history"]) await write(`${part}-2026-12-${day}-030000-nightly.sqlite`);
  await write("framework1-2026-12-01-120000-before-restoring.sqlite");
  await write("framework1-2026-12-24-before-5.5-08.sqlite");
  const backups = createBackupFolder(folder);
  await backups.read();
  expect(backups.list().map(({ name }) => name)[0]).toBe("framework1-2026-12-22-030000-nightly.sqlite");
  await backups.keepLatest("framework1", "nightly", 2);
  expect((await readdir(folder)).sort()).toEqual([
    "framework1-2026-12-01-120000-before-restoring.sqlite",
    "framework1-2026-12-21-030000-nightly.sqlite",
    "framework1-2026-12-22-030000-nightly.sqlite",
    "framework1-2026-12-24-before-5.5-08.sqlite",
    "history-2026-12-20-030000-nightly.sqlite",
    "history-2026-12-21-030000-nightly.sqlite",
    "history-2026-12-22-030000-nightly.sqlite",
  ]);
  expect(backups.list()).toHaveLength(6);
});

test("backups of history with the name from before are counted with the new ones", async () => {
  for (const name of ["history-2026-12-20", "history-2026-12-21", "framework1-history-2026-12-22"]) await write(`${name}-030000-nightly.sqlite`);
  const backups = createBackupFolder(folder);
  await backups.read();
  await backups.keepLatest("history", "nightly", 2);
  expect(backups.list().map(({ name }) => name)).toEqual(["framework1-history-2026-12-22-030000-nightly.sqlite", "history-2026-12-21-030000-nightly.sqlite"]);
});

test("a backup gets its name when it is finished, and two from the same second get different names", async () => {
  const backups = createBackupFolder(`${folder}/new`);
  await backups.read();
  const add = () => backups.add("framework1", "nightly", time(26), async (path) => void (await Bun.write(path, "copy")));
  expect(await add()).toMatchObject({ name: "framework1-2026-12-26-030000-nightly.sqlite", bytes: 4 });
  expect(await add()).toMatchObject({ name: "framework1-2026-12-26-030001-nightly.sqlite" });
  const failing = backups.add("history", "nightly", time(26), async (path) => {
    await Bun.write(path, "half");
    throw new Error("The disk is full");
  });
  expect(await failing.catch(({ message }) => message)).toBe("The disk is full");
  expect(await readdir(`${folder}/new`)).toHaveLength(2);
});
