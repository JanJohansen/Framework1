import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** A new repo in a folder of its own, with the branch `main` and one commit. */
export interface PracticeRepo {
  readonly folder: string;
  /** Runs Git in the repo, or in another folder. */
  git(words: string[], folder?: string): Promise<string>;
  write(file: string, text: string, folder?: string): Promise<void>;
  read(file: string, folder?: string): Promise<string>;
  /** Writes a file and commits it. */
  commit(file: string, text: string): Promise<void>;
  remove(): Promise<void>;
}

export async function makePracticeRepo(): Promise<PracticeRepo> {
  const outer = await realpath(await mkdtemp(join(tmpdir(), "f1-repo-")));
  const folder = join(outer, "project");
  const git = async (words: string[], at = folder) => {
    const child = Bun.spawn(["git", "-c", "user.name=Test", "-c", "user.email=test@localhost", ...words], { cwd: at, stdout: "pipe", stderr: "pipe", windowsHide: true });
    const [out, wrong, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    if (code !== 0) throw new Error(wrong);
    return out.trim();
  };
  const repo: PracticeRepo = {
    folder, git,
    write: async (file, text, at = folder) => void (await Bun.write(join(at, file), text)),
    read: (file, at = folder) => Bun.file(join(at, file)).text(),
    async commit(file, text) {
      await repo.write(file, text);
      await git(["add", "."]);
      await git(["commit", "-m", file]);
    },
    remove: () => rm(outer, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 }),
  };
  await git(["init", "--quiet", "-b", "main", folder], outer);
  // The same bytes on every computer.
  await git(["config", "core.autocrlf", "false"]);
  await repo.commit("a.txt", "one\ntwo\nthree\n");
  return repo;
}
