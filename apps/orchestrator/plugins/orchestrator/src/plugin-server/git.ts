import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { F1Error } from "@f1/sdk";

/*
 * What is done with Git for agents. All of it happens on this computer, and nothing here can send or fetch anything. An agent can write what is in a repo, so nothing that
 * a repo can hold is run: no hooks, and no programs that show differences.
 */

/** How many characters of a difference are given. */
const mostShown = 200_000;
const always = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "commit.gpgsign=false", "-c", "core.quotePath=false", "-c", "protocol.allow=never"];

async function run(folder: string, ...words: string[]): Promise<{ code: number; out: string; wrong: string }> {
  const child = Bun.spawn(["git", ...always, ...words], { cwd: folder, stdin: "ignore", stdout: "pipe", stderr: "pipe", windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_EDITOR: "true", LC_ALL: "C" } });
  const [out, wrong, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { code, out: out.trimEnd(), wrong: wrong.trimEnd() };
}

/** Fails with what Git says. */
async function git(folder: string, ...words: string[]): Promise<string> {
  const { code, out, wrong } = await run(folder, ...words);
  if (code !== 0) throw new F1Error("conflict", `Git could not do it: ${(wrong || out).slice(0, 1000)}`);
  return out;
}

/** The top folder of the repo that a folder belongs to, or `undefined` when it belongs to none. Fails when there is one that Git cannot use. */
async function repoOf(folder: string): Promise<string | undefined> {
  const { code, out, wrong } = await run(folder, "rev-parse", "--show-toplevel");
  if (code === 0) return realpathSync.native(resolve(out));
  if (wrong.includes("not a git repository") && !existsSync(join(folder, ".git"))) return undefined;
  throw new F1Error("conflict", `Git could not do it: ${wrong.slice(0, 1000)}`);
}

/**
 * Makes sure that a folder has a repo with a commit, which worktrees and merging need. A folder that is not there, or is empty, gets a new repo, and one without a commit gets
 * an empty one. Fails without changing anything when files are not in Git yet, since nobody has said that all of them are to be there, or when the folder is inside another repo.
 */
export async function prepareRepo(folder: string, author: string): Promise<void> {
  const isThere = existsSync(folder);
  const top = await repoOf(isThere ? folder : dirname(folder));
  if (top !== undefined && (!isThere || top !== realpathSync.native(folder))) throw new F1Error("invalid", `The folder is inside a repo. Give the folder of the repo itself, ${top}`);
  if (top !== undefined && (await run(folder, "rev-parse", "--verify", "HEAD")).code === 0) return;
  const hasFiles = isThere && (top === undefined ? readdirSync(folder).length > 0 : (await git(folder, "status", "--porcelain")) !== "");
  if (hasFiles) throw new F1Error("conflict", `The folder has files that are not in Git. ${top === undefined ? "Make a repo there and commit" : "Commit"} those that agents are to have, or choose an empty folder`);
  if (!isThere) await mkdir(folder);
  if (top === undefined) await git(folder, "init", "--quiet", "--initial-branch=main");
  await git(folder, "-c", `user.name=${author}`, "-c", "user.email=agents@localhost", "commit", "--quiet", "--allow-empty", "-m", "The project begins");
}

/** The branch that a repo has checked out. */
export async function branchOf(folder: string): Promise<string> {
  const branch = (await run(folder, "symbolic-ref", "--short", "HEAD")).out;
  if (!branch) throw new F1Error("invalid", "The repo has no branch checked out");
  return branch;
}

export const hasBranch = async (repo: string, branch: string): Promise<boolean> => (await run(repo, "rev-parse", "--verify", `refs/heads/${branch}`)).code === 0;

/** Makes a folder with a new branch that begins where `from` is. If both are there already, they are used as they are. */
export async function addWorktree(repo: string, path: string, branch: string, from: string): Promise<void> {
  if (existsSync(join(path, ".git"))) return;
  // One whose folder somebody has removed.
  await git(repo, "worktree", "prune");
  const isThere = await hasBranch(repo, branch);
  await git(repo, "worktree", "add", ...(isThere ? [path, branch] : ["-b", branch, path, from]));
}

/** Removes the folder and the branch of a task that has been merged. Fails when something in the folder is not committed, or not merged. */
export async function removeWorktree(repo: string, path: string, branch: string): Promise<void> {
  if (existsSync(path)) await git(repo, "worktree", "remove", path);
  if (await hasBranch(repo, branch)) await git(repo, "branch", "-d", branch);
}

const isMerging = async (folder: string) => (await run(folder, "rev-parse", "--verify", "MERGE_HEAD")).code === 0;

/** Commits everything that has changed in the folder, and says whether there was anything. Fails while a file still has the marks of a conflict. */
export async function commitAll(folder: string, message: string, author: string): Promise<boolean> {
  if (await isMerging(folder)) {
    const unsolved = (await git(folder, "diff", "--name-only", "--diff-filter=U")).split("\n").filter((file) => file && existsSync(join(folder, file)) && /^<{7} /m.test(readFileSync(join(folder, file), "utf8")));
    if (unsolved.length > 0) throw new F1Error("conflict", `These files still have the marks of a conflict: ${unsolved.join(", ")}`);
  }
  await git(folder, "add", "--all");
  if (!(await isMerging(folder)) && (await run(folder, "diff", "--cached", "--quiet")).code === 0) return false;
  const who = ["-c", `user.name=${author}`, "-c", "user.email=agents@localhost"];
  await git(folder, ...who, "commit", "--quiet", "-m", message);
  return true;
}

/** What a branch changes, compared with where it left the other one. */
export async function changesOf(repo: string, branch: string, from: string): Promise<string> {
  const all = await git(repo, "diff", "--no-ext-diff", "--no-textconv", `${from}...${branch}`);
  return all.length > mostShown ? `${all.slice(0, mostShown)}\n… the rest is left out` : all;
}

/** What has changed in a folder and is not committed. New files are only named. */
export async function changesIn(folder: string): Promise<string> {
  const [status, difference] = await Promise.all([git(folder, "status", "--short"), git(folder, "diff", "--no-ext-diff", "--no-textconv", "HEAD")]);
  return `${status}\n\n${difference}`.trim().slice(0, mostShown);
}

/** The files that both have changed so that Git cannot join them. */
async function conflictsBetween(repo: string, branch: string, into: string): Promise<string[]> {
  const { code, out, wrong } = await run(repo, "merge-tree", "--write-tree", "--name-only", "--no-messages", into, branch);
  if (code === 0) return [];
  if (code !== 1) throw new F1Error("conflict", `Git could not do it: ${wrong.slice(0, 1000)}`);
  return out.split("\n").slice(1).filter(Boolean);
}

/**
 * Merges the branch of a task into the branch that the repo has checked out. When both have changed the same, nothing is merged and the files are given back, and the
 * folder of the task then has both versions with the marks of Git, for whoever is to solve it. Fails without changing anything when the repo is not ready for it.
 */
export async function mergeTask(repo: string, { path, branch, into, message, author }: { path: string; branch: string; into: string; message: string; author: string }): Promise<{ conflicts: string[] }> {
  const present = await branchOf(repo);
  if (present !== into) throw new F1Error("conflict", `The repo has the branch ${present} checked out, and not ${into}. Check it out, and approve again`);
  const who = ["-c", `user.name=${author}`, "-c", "user.email=agents@localhost"];
  const conflicts = await conflictsBetween(repo, branch, into);
  if (conflicts.length > 0) {
    await run(path, ...who, "merge", "--no-edit", into);
    return { conflicts };
  }
  const { code, out, wrong } = await run(repo, ...who, "merge", "--no-ff", "--quiet", "-m", message, branch);
  if (code === 0) return { conflicts: [] };
  if (await isMerging(repo)) await git(repo, "merge", "--abort");
  throw new F1Error("conflict", `It could not be merged into ${into}: ${(wrong || out).slice(0, 1000)}`);
}
