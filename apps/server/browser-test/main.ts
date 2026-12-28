/**
 * Tries the finished page in the Edge that is installed on this computer. Several parts run at the same time, each
 * in a process of its own, with its own browser, server and saved data. A name, such as `lamps`, runs only
 * that part. It is a command of its own and not a part of `bun test`, because it needs a browser.
 */
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { finishFiles } from "../src/finished-files.ts";
import { installedPlugins } from "../src/installed-plugins.ts";
import { leaveRoom } from "../../../tools/leave-room.ts";
import { closeBrowserIn } from "./browser.ts";

/** In milliseconds. How long a part can take before it is stopped. It only ends one that would never finish. */
const partLimit = 1_800_000;
/**
 * How many run at the same time. Each has a whole browser, and with too many of them, some would wait too long for theirs. `bun run verify`
 * runs two groups, and so twice as many.
 */
const atOnce = 2;

const wanted = process.argv.slice(2);
const files = [...new Bun.Glob("*.browser.ts").scanSync({ cwd: import.meta.dir })].sort();
const parts = files.map((file) => file.replace(".browser.ts", "")).filter((part) => wanted.length === 0 || wanted.includes(part));
if (parts.length === 0) throw new Error(`There is no part called ${wanted.join(" or ")}`);

leaveRoom();
const startedAt = performance.now();
// Once, and not by all parts at the same time.
await finishFiles(installedPlugins);
const folder = await mkdtemp(`${tmpdir()}/f1-browser-test-`);
const waiting = parts.values();
const results: boolean[] = [];
await Promise.all(
  Array.from({ length: atOnce }, async () => {
    for (const part of waiting) results.push(await runPart(part));
  }),
);
await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
console.log(`\n${results.filter(Boolean).length} of ${parts.length} parts passed in ${((performance.now() - startedAt) / 1000).toFixed(1)} seconds`);
process.exit(results.every(Boolean) ? 0 : 1);

async function runPart(part: string): Promise<boolean> {
  const partFolder = `${folder}/${part}`;
  await mkdir(partFolder);
  const running = Bun.spawn([process.execPath, "test", "--timeout", "600000", `./${part}.browser.ts`], {
    cwd: import.meta.dir,
    env: { ...process.env, F1_BROWSER_TEST_FOLDER: partFolder },
    stdout: "pipe",
    stderr: "pipe",
    timeout: partLimit,
    killSignal: "SIGKILL",
  });
  const [output, errors, exitCode] = await Promise.all([running.stdout.text(), running.stderr.text(), running.exited]);
  // One that has been stopped could not close its browser itself.
  await closeBrowserIn(partFolder);
  const reason = running.signalCode ? ` (stopped after ${partLimit / 1000} seconds)` : "";
  console.log(`\n${exitCode === 0 ? "PASSED" : "FAILED"} ${part}${reason}\n${output}${errors}`);
  return exitCode === 0;
}
