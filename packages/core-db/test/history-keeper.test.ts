import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHistoryKeeper, type HistoryKeeper } from "../src/history/history-keeper.ts";

const address = "hue/lamp:outputs.on";
const ages = { everyEntry: 30, eachHour: 0, eachDay: 0 };

let folder: string;
let keeper: HistoryKeeper;
let problems: (string | undefined)[];
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "f1-history-"));
  problems = [];
});
afterEach(async () => {
  await keeper.close();
  await rm(folder, { recursive: true, force: true });
});

function start(file?: string) {
  keeper = createHistoryKeeper({ file, onProblem: (problem) => problems.push(problem) });
}

function saveTwo() {
  keeper.save({ op: "record", address, form: "choice", ages });
  keeper.save({ op: "state", address, ts: 1000, value: true, now: 1000 });
  keeper.save({ op: "state", address, ts: 2000, value: false, now: 2000 });
}

const both = [
  { ts: 1000, value: true },
  { ts: 2000, value: false },
];

for (const place of ["memory", "a file"] as const) {
  test(`what has been saved can be read at once, from ${place}`, async () => {
    start(place === "memory" ? undefined : join(folder, "history.sqlite"));
    saveTwo();
    expect((await keeper.read(address, {})).entries).toEqual(both);
    expect(await keeper.size()).toEqual({ bytes: expect.any(Number), ports: 1 });
    expect(await keeper.sizes()).toMatchObject([{ address, entries: 2, since: 1000 }]);
    await keeper.remove("hue/lamp");
    expect((await keeper.read(address, {})).entries).toEqual([{ ts: expect.any(Number), value: false }]);
    expect(problems.filter((problem) => problem !== undefined)).toEqual([]);
  });
}

test("everything is in the file when it has been closed, and it can be closed twice", async () => {
  const file = join(folder, "history.sqlite");
  start(file);
  saveTwo();
  await keeper.close();
  await keeper.close();
  start(file);
  expect((await keeper.read(address, {})).entries.slice(0, 2)).toEqual(both);
});

test("no file is made as long as there is nothing to save or read", async () => {
  const file = join(folder, "history.sqlite");
  start(file);
  await keeper.close();
  expect(await Bun.file(file).exists()).toBe(false);
});

test("a file that cannot be used is a problem that is told, and whoever reads gets an error", async () => {
  // A folder cannot be opened as a file.
  const file = join(folder, "history.sqlite");
  await mkdir(file);
  start(file);
  saveTwo();
  await expect(keeper.read(address, {})).rejects.toMatchObject({ code: "failed" });
  expect(problems.at(-1)).toContain("History cannot be saved");
  // When it can be used again, nothing is missing.
  await rm(file, { recursive: true });
  expect((await keeper.read(address, {})).entries).toEqual(both);
  expect(problems.at(-1)).toBeUndefined();
});
