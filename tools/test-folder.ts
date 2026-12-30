/**
 * Where the tests have their files: in a folder next to the repo, and not in the one of the system for temporary files. Windows Search indexes that one, and it did so with
 * thousands of files of tests while they ran. It cannot be inside the repo, since tests of Git need a folder that is in none.
 *
 * Call `useTestFolder` once, before anything else is started. Tests go on using `tmpdir()`, and get a folder of this run, which is removed when the command ends.
 * Give what you start `env: process.env`, since Bun otherwise gives it the environment that the command itself began with.
 */
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

/** Also has what the commands leave for somebody to look at, such as pictures, each in a folder of its own. */
export const testFiles = `${resolve(import.meta.dir, "..")}.tests`;

const runName = /^run-(\d+)$/;

export function useTestFolder(): void {
  // A command inside another one, such as those of `verify`, uses the folder that is there.
  if (process.env.F1_TEST_RUN) return;
  mkdirSync(testFiles, { recursive: true });
  // One that was stopped could not remove its own.
  for (const name of readdirSync(testFiles)) {
    const program = runName.exec(name)?.[1];
    if (program && !isRunning(Number(program))) remove(`${testFiles}/${name}`);
  }
  const folder = resolve(testFiles, `run-${process.pid}`);
  mkdirSync(folder, { recursive: true });
  // Windows reads the first two, and others the third.
  for (const name of ["TEMP", "TMP", "TMPDIR", "F1_TEST_RUN"]) process.env[name] = folder;
  process.on("exit", () => remove(folder));
}

/** What cannot be removed now, such as a file that a program still has open, is removed by a later command. */
function remove(folder: string): void {
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  } catch {}
}

/** Whether the program with this number is still there. */
export function isRunning(program: number): boolean {
  try {
    return process.kill(program, 0);
  } catch (error) {
    // It is there, and belongs to somebody else.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}
