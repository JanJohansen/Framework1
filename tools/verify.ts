/**
 * Runs the type check and the tests, also those with a browser, with several at the same time. It prints
 * a line for each part and what failed in it, and ends with exit code 1 if anything did.
 *
 * `bun run verify` runs the tests that can be affected by what has changed since the last push, and says why.
 * `bun run verify all` runs all of them, and `bun run verify speech flow` runs those of two segments, which
 * are the plugins, the apps, `framework` and `tools`. See `affected.ts` for how they are found.
 */
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { allTests, testsFor, testsOf, type Repo, type Selection } from "./affected.ts";
import { leaveRoom } from "./leave-room.ts";
import { readRepo } from "./modules.ts";
import { noteSlowMoments } from "./slow-moments.ts";
import { testFiles, useTestFolder } from "./test-folder.ts";

const root = `${import.meta.dir}/..`;
/** Everything that each part printed, for when the short report is not enough. */
const outputFolder = `${testFiles}/verify`;
const startedAt = performance.now();
const { chosen, needsCheck } = select(await readRepo());
if (!needsCheck) {
  console.log("Nothing but documents has changed since the last push, so there is nothing to run");
  process.exit(0);
}
printReasons();
noteSlowMoments();
/** How many threads of the processor the tests may use. */
const threads = leaveRoom();
useTestFolder();
const failed: string[] = [];

/** With the long time limit of `test.ts`, which only ends a test that hangs. */
const testCommand = ["bun", "run", "test"];

/** The browser tests that take longest. They begin first, so that none of them is left alone at the end. */
const slowBrowserParts = ["editing", "admin", "plugin-template", "explorer-architecture", "always", "approval", "frame", "failing", "flow-code", "explorer-looks", "explorer-large", "panels"];

await mkdir(outputFolder, { recursive: true });
const tests = chosen.filter(({ test }) => !test.isBrowser).map(({ test }) => test.file);
const browserParts = chosen.filter(({ test }) => test.isBrowser).map(({ test }) => test.file.split("/").at(-1)!.replace(".browser.ts", ""));
const isHubTest = (file: string) => file.startsWith("framework/test-hub/");

await Promise.all([
  run("check", ["bunx", "tsc"]),
  run("check-main-frame", ["bunx", "vue-tsc", "--project", "framework/main-frame"]),
  run("check-plugins", ["bunx", "vue-tsc", "--project", "plugins"]),
  // Without any files, Bun would run all tests that it finds.
  ...divide(tests.filter((file) => !isHubTest(file)), 4).filter((files) => files.length > 0).map((files, group) => run(`tests-${group + 1}`, [...testCommand, ...files])),
  runHubTests(tests.filter(isHubTest)),
]);

// After the other tests, since a browser needs much of the processor and everything would only take longer.
if (browserParts.length > 0) {
  const slowestFirst = [...slowBrowserParts.filter((part) => browserParts.includes(part)), ...browserParts.filter((part) => !slowBrowserParts.includes(part))];
  // One command, which decides how many run at the same time.
  await run("browser", ["bun", "run", "test:browser", ...slowestFirst]);
}

console.log(`\n${failed.length === 0 ? "All of it passed" : `FAILED: ${failed.join(", ")}`} in ${seconds()} s. The complete output is in ${resolve(outputFolder)}`);
process.exit(failed.length === 0 ? 0 : 1);

/** Runs a command, saves what it prints, and reports it in a few lines. */
async function run(name: string, command: string[], isQuiet = false): Promise<void> {
  const running = Bun.spawn(command, { cwd: root, env: process.env, stdout: "pipe", stderr: "pipe" });
  const [output, errors, exitCode] = await Promise.all([running.stdout.text(), running.stderr.text(), running.exited]);
  const lines = `${output}${errors}`.split(/\r?\n/);
  await Bun.write(`${outputFolder}/${name}.txt`, lines.join("\n"));
  if (exitCode !== 0) failed.push(name);
  else if (isQuiet) return;
  // The browser tests give the numbers of each part, and then how many parts there were.
  const parts = lines.filter((line) => line.includes("parts passed"));
  const counts = parts.length > 0 ? parts : lines.filter((line) => /^ *\d+ (pass|fail)$/.test(line)).map((line) => line.trim());
  console.log(`${exitCode === 0 ? "passed" : "FAILED"} ${name} after ${seconds()} s${counts.length > 0 ? `: ${counts.join(", ")}` : ""}`);
  if (exitCode !== 0) for (const line of lines.filter((line) => /\(fail\)|error TS|^error:|^FAILED/.test(line)).slice(0, 25)) console.log(`  ${line}`);
}

/** Each file in a process of its own, since many of them wait for real times and would otherwise wait one after the other. */
async function runHubTests(files: string[]): Promise<void> {
  if (files.length === 0) return;
  const waiting = files.values();
  const failedBefore = failed.length;
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(8, Math.floor(threads / 2))) }, async () => {
      for (const file of waiting) await run(`hub-${nameOf(file)}`, [...testCommand, file], true);
    }),
  );
  const failedNow = failed.slice(failedBefore).filter((name) => name.startsWith("hub-")).length;
  console.log(`${failedNow === 0 ? "passed" : "FAILED"} hub after ${seconds()} s: ${files.length - failedNow} of ${files.length} files`);
}

/** The tests that were asked for, or else those that the change can affect. */
function select(repo: Repo): Selection {
  const wanted = process.argv.slice(2);
  if (wanted.includes("all")) return allTests(repo);
  return wanted.length > 0 ? testsOf(repo, wanted) : testsFor(repo, changedFiles());
}

/** What is different from what was last pushed: in commits, in files that are not committed yet, and in new ones. */
function changedFiles(): string[] {
  const base = git("merge-base", "HEAD", "origin/main")[0]!;
  return [...new Set([...git("diff", "--name-only", "--no-renames", base), ...git("ls-files", "--others", "--exclude-standard")])];
}

function git(...given: string[]): string[] {
  // Without quotes around names with other letters than those of English.
  const { stdout, stderr, exitCode } = Bun.spawnSync(["git", "-c", "core.quotePath=false", ...given], { cwd: root });
  if (exitCode !== 0) throw new Error(`git ${given[0]} failed: ${stderr.toString().trim()}`);
  return stdout.toString().split("\n").filter(Boolean);
}

/** One line for each segment and reason, with how many tests they have. */
function printReasons(): void {
  const counts = new Map<string, number>();
  for (const { segment, reason } of chosen) counts.set(`${segment}, since ${reason}`, (counts.get(`${segment}, since ${reason}`) ?? 0) + 1);
  console.log(chosen.length === 0 ? "The type check, since no test here can try what has changed\n" : "The type check, and the files with tests of:");
  for (const [line, count] of counts) console.log(`${String(count).padStart(4)}  ${line}`);
  if (chosen.length > 0) console.log("");
}

/** Deals a list out like cards. */
function divide(list: string[], count: number): string[][] {
  return Array.from({ length: count }, (_, group) => list.filter((_, index) => index % count === group));
}

function nameOf(file: string): string {
  return file.split("/").at(-1)!.replace(".test.ts", "");
}

function seconds(): number {
  return Math.round((performance.now() - startedAt) / 1000);
}
