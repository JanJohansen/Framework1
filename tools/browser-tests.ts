/**
 * Tries the finished page in the Edge that is installed on this computer. Several parts run at the same time, each
 * in a process of its own, with its own browser, server and saved data. A name, such as `lamps`, runs only
 * that part. It is a command of its own and not a part of `bun test`, because it needs a browser.
 */
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { closeBrowserIn } from "../framework/browser-test/src/index.ts";
import { browserTests, finishAllApps, type BrowserTest } from "./apps.ts";
import { leaveRoom } from "./leave-room.ts";
import { noteSlowMoments } from "./slow-moments.ts";
import { useTestFolder } from "./test-folder.ts";

/** In milliseconds. How long a part can take before it is stopped. It only ends one that would never finish. */
const partLimit = 1_800_000;
/** How many run at the same time, also in `bun run verify`. Each has a whole browser, and with more of them the computer becomes sluggish for whoever uses it meanwhile. */
const atOnce = 2;

const wanted = process.argv.slice(2);
/** In the order in which they were given. */
const parts = browserTests()
  .filter(({ part }) => wanted.length === 0 || wanted.includes(part))
  .sort((first, second) => wanted.indexOf(first.part) - wanted.indexOf(second.part));
if (parts.length === 0) throw new Error(`There is no part called ${wanted.join(" or ")}`);

noteSlowMoments();
leaveRoom();
useTestFolder();
const startedAt = performance.now();
// Once, and not by all parts at the same time.
await finishAllApps();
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

async function runPart({ part, folder: appFolder }: BrowserTest): Promise<boolean> {
  const partFolder = `${folder}/${part}`;
  await mkdir(partFolder);
  const running = Bun.spawn([process.execPath, "test", "--timeout", "600000", `./${part}.browser.ts`], {
    cwd: appFolder,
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
