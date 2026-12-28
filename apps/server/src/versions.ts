import { watch } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import type { Versions } from "@f1/core";

/** What F1 is made from. A change to anything else, such as a document, is no new version. */
const ownFiles = ["apps", "packages", "plugins", "package.json", "bun.lock", "bunfig.toml"];
/** What GitHub makes a version of. The same as `paths` in .github/workflows/image.yml, so that a commit is called the same in both places. */
const releasedFiles = ["apps", "packages", "plugins", "docker/f1", "package.json", "bun.lock", "bunfig.toml", "tsconfig.json", ".github/workflows/image.yml"];
/** In milliseconds. How long nothing more must have happened, since Git writes several times for one commit. */
const settlingTime = 200;
/** How many changes are told about. */
const mostNews = 30;

export interface VersionsInFolder extends Versions {
  /** What people call the version that is there now, such as `2026-12-28.3`: its day, and its number among the versions of that day. */
  release(): Promise<string>;
}

/** The versions of F1 in a folder, each of which is a commit. Nothing is fetched from anywhere, and nothing in the folder is changed. */
export function versionsIn(folder: string): VersionsInFolder {
  async function git(...given: string[]): Promise<string> {
    // Without the lock, it is never in the way of somebody who commits at the same time.
    const running = Bun.spawn(["git", "--no-optional-locks", ...given], { cwd: folder, stdin: "ignore", stdout: "pipe", stderr: "pipe", windowsHide: true });
    const [output, problem, exitCode] = await Promise.all([running.stdout.text(), running.stderr.text(), running.exited]);
    if (exitCode !== 0) throw new Error(problem.trim());
    return output.trim();
  }
  const current = () => git("rev-parse", "HEAD");
  // The names are looked for from the top of the folder, also those that are not there.
  const only = (names: readonly string[]) => ["--", ...names.map((name) => `:(top)${name}`)];
  const own = only(ownFiles);

  return {
    current,
    async release() {
      // The day of each version where it was made, the latest first.
      const days = (await git("log", "--format=%cs", ...only(releasedFiles))).split("\n");
      return `${days[0]}.${days.filter((day) => day === days[0]).length}`;
    },
    async newsSince(version) {
      if ((await current()) === version) return [];
      const lines = await git("log", `--max-count=${mostNews}`, "--format=%s", `${version}..HEAD`, ...own);
      return lines === "" ? [] : lines.split("\n");
    },
    onChange(listener) {
      let hasEnded = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let watcher: ReturnType<typeof watch> | undefined;
      // Git writes a line there each time the folder gets another version.
      git("rev-parse", "--git-path", "logs/HEAD")
        .then((path) => {
          if (hasEnded) return;
          const file = resolve(folder, path);
          watcher = watch(dirname(file), (_, name) => {
            if (name !== null && !name.startsWith(basename(file))) return;
            clearTimeout(timer);
            timer = setTimeout(listener, settlingTime);
          });
          watcher.on("error", () => watcher?.close());
        })
        // F1 then finds it when it looks the next time.
        .catch(() => {});
      return () => {
        hasEnded = true;
        clearTimeout(timer);
        watcher?.close();
      };
    },
    hasUnfinished: async () => (await git("status", "--porcelain", ...own)) !== "",
  };
}
