import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rename, rm, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { followUpdaterLog, updaterIn } from "../src/updater.ts";

/** Those that the updater in apps/home/docker/f1/docker-compose.yml shares with F1. The updater itself is tried in apps/home/docker/test. */
let folder: string;
const commit = "c".repeat(40);
const times = { lookEvery: 5, answersWithin: 600_000, aliveFor: 600_000 };
/** Shorter than any answer takes. */
const atOnce = -1;

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-updater-`);
  await mkdir(`${folder}/asked`);
  await mkdir(`${folder}/answered`);
});
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));

const isAlive = () => Bun.write(`${folder}/answered/alive`, "");
/** The updater has said nothing for a long time. */
async function die() {
  const longAgo = new Date(Date.now() - 2 * times.aliveFor);
  await utimes(`${folder}/answered/alive`, longAgo, longAgo);
}
const wanted = () => Bun.file(`${folder}/asked/version`).text().catch(() => "");
async function nextRequest(before = "") {
  while (true) {
    const request = (await wanted()).trim();
    if (request !== "" && request !== before) return request;
    await Bun.sleep(2);
  }
}
async function answer(request: string, ...lines: string[]) {
  await Bun.write(`${folder}/answered/new`, [request, ...lines, ""].join("\n"));
  // The real updater runs on Linux. Windows replaces no file while F1 reads it, which it does all the time here.
  while (true) {
    try {
      return await rename(`${folder}/answered/new`, `${folder}/answered/state`);
    } catch (error) {
      if (!["EPERM", "EACCES", "EBUSY"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
      await Bun.sleep(1);
    }
  }
}

test("it is known whether the updater runs", async () => {
  const updater = updaterIn(folder, times);
  await expect(updater.requireRunning()).rejects.toThrow("updater does not run");
  await isAlive();
  await updater.requireRunning();
  await die();
  await expect(updater.requireRunning()).rejects.toThrow("updater does not run");
  await expect(updaterIn(`${folder}/nowhere`, times).requireRunning()).rejects.toThrow("updater does not run");
});

test("the updater is told which version to start, and why it could not is passed on", async () => {
  await isAlive();
  const updater = updaterIn(folder, times);
  const asking = updater.start(commit).catch(({ message }) => message);
  const request = await nextRequest();
  expect(request).toStartWith(`${commit} `);
  await answer(request, "downloading");
  await Bun.sleep(20);
  await answer(request, "failed", "The disk is full", "Really");
  expect(await asking).toBe("The disk is full\nReally");
  expect(await wanted()).toBe("");
});

test("the same version can be asked for again, and the earlier answer does not count", async () => {
  await isAlive();
  const updater = updaterIn(folder, times);
  const first = updater.start(commit).catch(({ message }) => message);
  const request = await nextRequest();
  await answer(request, "failed", "No connection");
  await first;
  const second = updater.start(commit).catch(({ message }) => message);
  const another = await nextRequest();
  expect(another).not.toBe(request);
  await answer(another, "failed", "Still none");
  expect(await second).toBe("Still none");
});

test("an updater that does not answer, or is gone meanwhile, is told about, and does not find the request later", async () => {
  await isAlive();
  const updater = updaterIn(folder, { ...times, answersWithin: atOnce });
  await expect(updater.start(commit)).rejects.toThrow("updater does not answer");
  expect(await wanted()).toBe("");

  const asking = updaterIn(folder, times).start(commit).catch(({ message }) => message);
  await answer(await nextRequest(), "downloading");
  await die();
  expect(await asking).toContain("updater does not run");
  expect(await wanted()).toBe("");
});

test("F1 says so when the updater is finished and F1 still runs", async () => {
  await isAlive();
  const asking = updaterIn(folder, times).start(commit).catch(({ message }) => message);
  await answer(await nextRequest(), "started");
  expect(await asking).toContain("did not restart");
});

test("each line that the updater writes is put in the log once, also when F1 is restarted meanwhile", async () => {
  const written: string[] = [];
  const write = ({ source, text }: { source: string; text: string }) => void written.push(`${source} ${text}`);
  const writeLog = (...lines: string[]) => Bun.write(`${folder}/answered/log`, lines.join("\n"));
  const position = `${folder}/saved/updater.json`;
  const savedLines = async () => ((await Bun.file(position).json().catch(() => undefined)) as { lines: number } | undefined)?.lines;
  const until = async (isTrue: () => unknown) => {
    while (!(await isTrue())) await Bun.sleep(2);
  };
  const stop = followUpdaterLog(folder, position, write, 2);
  await writeLog(`${commit} 1`, "downloading", "half a li");
  await until(async () => (await savedLines()) === 1);
  stop();
  await writeLog(`${commit} 1`, "downloading", "half a line", "started", "");
  const stopAgain = followUpdaterLog(folder, position, write, 2);
  await until(async () => (await savedLines()) === 3);
  await writeLog(`${commit} 2`, "downloading", "");
  await until(async () => (await savedLines()) === 1);
  stopAgain();
  expect(written).toEqual(["downloading", "half a line", "started", "downloading"].map((text) => `f1/update ${text}`));
});
