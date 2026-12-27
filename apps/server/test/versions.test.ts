import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { versionsIn } from "../src/versions.ts";

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-versions-`);
  await git("init", "--quiet");
  await mkdir(`${folder}/apps`);
  await commit("apps/main.ts", "The first");
});
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));

async function git(...given: string[]) {
  const running = Bun.spawn(["git", "-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...given], { cwd: folder, stdout: "ignore", stderr: "pipe" });
  if ((await running.exited) !== 0) throw new Error(await running.stderr.text());
}
async function commit(file: string, message: string) {
  await Bun.write(`${folder}/${file}`, message);
  await git("add", "-A");
  await git("commit", "--quiet", "-m", message);
}

test("what is new is the first line of each commit that changes what runs, the latest first", async () => {
  const versions = versionsIn(folder);
  const first = await versions.current();
  expect(await versions.newsSince(first)).toEqual([]);
  await commit("apps/main.ts", "The second – with a dash\n\nMore about it");
  await commit("docs.md", "Only a document");
  await commit("packages/core.ts", "The third");
  expect(await versions.newsSince(first)).toEqual(["The third", "The second – with a dash"]);
  expect(await versions.current()).not.toBe(first);
  expect(await versions.newsSince(await versions.current())).toEqual([]);
});

test("only files that belong to F1 count as unfinished, also new ones", async () => {
  const versions = versionsIn(folder);
  await Bun.write(`${folder}/notes.md`, "Notes");
  expect(await versions.hasUnfinished()).toBe(false);
  await Bun.write(`${folder}/apps/new.ts`, "New");
  expect(await versions.hasUnfinished()).toBe(true);
  await git("add", "-A");
  await git("commit", "--quiet", "-m", "New");
  expect(await versions.hasUnfinished()).toBe(false);
  await Bun.write(`${folder}/apps/main.ts`, "Changed");
  expect(await versions.hasUnfinished()).toBe(true);
});

test("a new version is told about at once, and not after the end", async () => {
  let count = 0;
  const stop = versionsIn(folder).onChange(() => count++);
  // Until it listens, which takes a moment.
  while (count === 0) {
    await commit("apps/main.ts", crypto.randomUUID());
    await Bun.sleep(400);
  }
  const before = count;
  const startedAt = performance.now();
  await commit("apps/main.ts", "Another");
  while (count === before) await Bun.sleep(5);
  expect(performance.now() - startedAt).toBeLessThan(2000);
  await Bun.sleep(400);
  stop();
  const after = count;
  await commit("apps/main.ts", "One more");
  await Bun.sleep(400);
  expect(count).toBe(after);
});

test("a folder without versions says so", async () => {
  const empty = await mkdtemp(`${tmpdir()}/f1-no-versions-`);
  try {
    expect(await versionsIn(empty).current().then(() => "found", () => "failed")).toBe("failed");
  } finally {
    await rm(empty, { recursive: true, force: true });
  }
});
