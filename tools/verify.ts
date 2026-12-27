/**
 * Runs the type check, all tests and the browser tests in about two minutes, with several at the same time. It
 * prints a line for each part and what failed in it, and ends with exit code 1 if anything did.
 *
 * `bun run verify` runs everything, `bun run verify none` leaves out the browser tests, and
 * `bun run verify flow-tree history` runs only those parts of them.
 */
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { finishFiles } from "../apps/server/src/finished-files.ts";
import { installedPlugins } from "../apps/server/src/installed-plugins.ts";
import { leaveRoom } from "./leave-room.ts";

const root = `${import.meta.dir}/..`;
/** Everything that each part printed, for when the short report is not enough. */
const outputFolder = `${tmpdir()}/f1-verify`;
const startedAt = performance.now();
/** How many threads of the processor the tests may use. */
const threads = leaveRoom();
const failed: string[] = [];

/** A test usually has 5 seconds, which is too little for some of them while everything else is tested too. */
const testCommand = ["bun", "test", "--timeout", "20000"];

/** These measure how fast something is or have short time limits, so they fail when the computer is busy. They run last, one at a time. */
const testsThatRunAlone = [
  "packages/test-hub/test/reconnecting.test.ts",
  "plugins/explorer/test/filters.test.ts",
  "plugins/flow/test/script-declarations.test.ts",
];

/** The browser tests that take longest. They are divided first, so that both groups take about equally long. */
const slowBrowserParts = ["editing", "admin", "demo", "explorer-architecture", "always", "approval", "frame", "failing", "flow-code", "explorer-looks", "explorer-large", "panels"];

await mkdir(outputFolder, { recursive: true });
const wantedBrowserParts = process.argv.slice(2);
const tests = findFiles("{apps,packages,plugins}/**/test/**/*.test.ts").filter((file) => !testsThatRunAlone.includes(file));
const isHubTest = (file: string) => file.startsWith("packages/test-hub/");

await Promise.all([
  run("check", ["bunx", "tsc"]),
  run("check-web", ["bunx", "vue-tsc", "--project", "apps/web"]),
  run("check-plugins", ["bunx", "vue-tsc", "--project", "plugins"]),
  ...divide(tests.filter((file) => !isHubTest(file)), 4).map((files, group) => run(`tests-${group + 1}`, [...testCommand, ...files])),
  runHubTests(tests.filter(isHubTest)),
]);

// After the other tests, since the load would make those with time limits fail.
if (wantedBrowserParts.length > 0) {
  if (wantedBrowserParts[0] !== "none") await run("browser", ["bun", "run", "test:browser", ...wantedBrowserParts]);
} else {
  // Once, since both groups would otherwise compile the same files at the same time.
  await finishFiles(installedPlugins);
  const parts = findFiles("apps/server/browser-test/*.browser.ts").map((file) => file.split("/").at(-1)!.replace(".browser.ts", ""));
  const slowestFirst = [...slowBrowserParts.filter((part) => parts.includes(part)), ...parts.filter((part) => !slowBrowserParts.includes(part))];
  await Promise.all(divide(slowestFirst, 2).map((group, index) => run(`browser-${index + 1}`, ["bun", "run", "test:browser", ...group])));
}

for (const file of testsThatRunAlone) await run(nameOf(file), ["bun", "test", file]);

console.log(`\n${failed.length === 0 ? "Everything passed" : `FAILED: ${failed.join(", ")}`} in ${seconds()} s. The complete output is in ${resolve(outputFolder)}`);
process.exit(failed.length === 0 ? 0 : 1);

/** Runs a command, saves what it prints, and reports it in a few lines. */
async function run(name: string, command: string[], isQuiet = false): Promise<void> {
  const running = Bun.spawn(command, { cwd: root, stdout: "pipe", stderr: "pipe" });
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

function findFiles(pattern: string): string[] {
  return [...new Bun.Glob(pattern).scanSync({ cwd: root })].map((file) => file.replaceAll("\\", "/")).filter((file) => !file.includes("node_modules")).sort();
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
