import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { holdTimers } from "@f1/test-hub";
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
  await commit("framework/core.ts", "The third");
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
  // Git writes several times for one commit, so it waits until nothing more happens.
  const settling = holdTimers(200);
  let count = 0;
  const stop = versionsIn(folder).onChange(() => count++);
  // Until it listens, which takes a moment.
  while (settling.waiting === 0) await commit("apps/main.ts", crypto.randomUUID());
  expect(count).toBe(0);
  settling.pass();
  expect(count).toBe(1);
  await commit("apps/main.ts", "Another");
  while (settling.waiting === 0) await Bun.sleep(5);
  // However often Git has written, it is one timer.
  expect(settling.waiting).toBe(1);
  stop();
  expect(settling.waiting).toBe(0);
  await commit("apps/main.ts", "One more");
  settling.pass();
  settling.release();
  expect(count).toBe(1);
});

test("a folder without versions says so", async () => {
  const empty = await mkdtemp(`${tmpdir()}/f1-no-versions-`);
  try {
    expect(await versionsIn(empty).current().then(() => "found", () => "failed")).toBe("failed");
  } finally {
    await rm(empty, { recursive: true, force: true });
  }
});

test("a version is called by its day and its number among those of that day, whatever only changes documents", async () => {
  const commitOn = async (date: string, file: string) => {
    await Bun.write(`${folder}/${file}`, crypto.randomUUID());
    await git("add", "-A");
    const committing = Bun.spawn(["git", "-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "Changed"], { cwd: folder, stdout: "ignore", stderr: "inherit", env: { ...process.env, GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date } });
    expect(await committing.exited).toBe(0);
  };
  const { release } = versionsIn(folder);
  // The day is that of whoever made it, which is another one in UTC.
  await commitOn("2090-01-02T00:30:00+01:00", "apps/main.ts");
  expect(await release()).toBe("2090-01-02.1");
  await commitOn("2090-01-02T12:00:00+01:00", "framework/core.ts");
  await commitOn("2090-01-02T13:00:00+01:00", "docs.md");
  expect(await release()).toBe("2090-01-02.2");
  await commitOn("2090-01-03T12:00:00+01:00", "plugins/lamp.ts");
  expect(await release()).toBe("2090-01-03.1");
});
