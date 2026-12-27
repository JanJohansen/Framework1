import type { UpdateSource } from "@f1/core";
import { versionsIn } from "./versions.ts";

/** How much of what went wrong is shown on the page. The rest is in the window of F1. */
const longestProblem = 1000;

/**
 * What F1 needs in order to be restarted with a new version from the folder that it runs from. `programArguments` are those that F1 was started with.
 * `undefined` where there are no versions, such as in a copy without its history.
 */
export async function updatesFor(programArguments: readonly string[], restart: () => void): Promise<UpdateSource | undefined> {
  const versions = versionsIn(Bun.fileURLToPath(import.meta.resolve("../../..")));
  let running: string;
  try {
    running = await versions.current();
  } catch (error) {
    console.log(`The page will not tell about new versions of Framework1. ${error instanceof Error ? error.message : error}`);
    return undefined;
  }
  return {
    running,
    versions,
    async prepare() {
      let problem: string | undefined;
      const preparing = Bun.spawn([process.execPath, `${import.meta.dir}/prepare.ts`, ...programArguments], {
        stdio: ["ignore", "inherit", "inherit"],
        ipc: (message) => void (problem = String(message)),
        windowsHide: true,
      });
      const exitCode = await preparing.exited;
      if (exitCode !== 0) throw new Error(problem === undefined ? `The window of Framework1 says why (exit code ${exitCode})` : Bun.stripANSI(problem).slice(0, longestProblem));
    },
    restart,
  };
}
