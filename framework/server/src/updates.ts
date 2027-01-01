import { dirname } from "node:path";
import { readLines, type UpdateSource } from "@f1/core";
import { publishedVersions, type PublishedAt } from "./published-versions.ts";
import type { Supervisor } from "./supervisor.ts";
import { updaterFolder, updaterIn } from "./updater.ts";
import { versionsIn } from "./versions.ts";

/** How much of what went wrong is shown on the page. The rest is in the window of F1. */
const longestProblem = 1000;

/** Such as `[0.26ms] ".env"`. `bun install` tells in this way which files with settings it has read, as if it were an error, and has no option against it. */
const readSettingsFiles = /^\[[\d.]+m?s\] "\.env[^"]*"(, "\.env[^"]*")*$/;

/**
 * What F1 needs in order to be restarted with a new version from the folder that has `appFile`. `programArguments` are those that F1 was started with.
 * `write` gets what is written while a version is prepared, for the log. `undefined` where there are no versions, such as in a copy without its history.
 */
export async function updatesFor(appFile: string, programArguments: readonly string[], restart: () => void, write?: Supervisor["write"]): Promise<UpdateSource | undefined> {
  const folder = dirname(appFile);
  const versions = versionsIn(folder);
  let running: string;
  try {
    running = await versions.current();
  } catch (error) {
    console.log(`The page will not tell about new versions. ${error instanceof Error ? error.message : error}`);
    return undefined;
  }
  return {
    running,
    // F1 can do without it.
    release: await versions.release().catch(() => undefined),
    versions,
    async prepare() {
      await installPackages(folder, write);
      let problem: string | undefined;
      const preparing = Bun.spawn([process.execPath, `${import.meta.dir}/prepare.ts`, ...programArguments], {
        stdio: ["ignore", write ? "pipe" : "inherit", write ? "pipe" : "inherit"],
        ipc: (message) => void (problem = String(message)),
        windowsHide: true,
      });
      const [exitCode] = await Promise.all([preparing.exited, ...(write ? [[preparing.stdout, false] as const, [preparing.stderr, true] as const].map(([stream, isError]) => readLines(stream as ReadableStream<Uint8Array>, (text) => write({ source: "f1/update", isError, text }))) : [])]);
      if (exitCode !== 0) throw new Error(problem === undefined ? `The window of the server says why (exit code ${exitCode})` : Bun.stripANSI(problem).slice(0, longestProblem));
    },
    restart,
  };
}

/**
 * Lets the packages of a new version find each other, which they cannot when it has a new one, or one that has moved. It also fetches the packages of others that
 * it needs. It takes no time when there is nothing new. The F1 that runs has its own code in memory already.
 */
export async function installPackages(folder: string, write: Supervisor["write"] = () => {}): Promise<void> {
  const installing = Bun.spawn([process.execPath, "install", "--frozen-lockfile"], { cwd: folder, stdin: "ignore", stdout: "pipe", stderr: "pipe", windowsHide: true });
  const problems: string[] = [];
  const line = (isError: boolean) => (text: string) => {
    if (isError && readSettingsFiles.test(Bun.stripANSI(text).trim())) return;
    if (isError) problems.push(text);
    write({ source: "f1/update", isError, text });
  };
  const [exitCode] = await Promise.all([installing.exited, readLines(installing.stdout, line(false)), readLines(installing.stderr, line(true))]);
  if (exitCode !== 0) throw new Error(`The packages could not be installed. ${Bun.stripANSI(problems.join("\n")).trim().slice(-longestProblem)}`);
}

/**
 * The same for an app in a container, whose images are at `publishedAt`, and which was made from the commit `running`, which people call `release`. A new version is another image there, and the updater starts F1 with it.
 * `folder` is what F1 shares with the updater.
 */
export function updatesInContainer(publishedAt: PublishedAt, running: string, release?: string, folder = updaterFolder): UpdateSource {
  const published = publishedVersions({ ...publishedAt, running });
  const updater = updaterIn(folder);
  return {
    running,
    release,
    versions: {
      ...published,
      async newsSince(version) {
        // Nobody is told about a version that they cannot get.
        await updater.requireRunning();
        return published.newsSince(version);
      },
    },
    prepare: async () => updater.start(await published.current()),
    // The updater does it.
    restart() {},
  };
}
