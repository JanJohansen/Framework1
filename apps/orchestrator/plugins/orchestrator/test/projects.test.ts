import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startProjects, type Project, type Projects, type TaskPlace } from "../src/plugin-server/projects.ts";
import { makePracticeRepo, type PracticeRepo } from "./practice-repo.ts";

let hub: TestHub;
let repo: PracticeRepo;
let administrator: Client;
let projects: Projects;
let users: string[];
let id: string;
let project: Project;

beforeEach(async () => {
  [hub, repo] = await Promise.all([startTestHub({ plugins: ["orchestrator"] }), makePracticeRepo()]);
  users = [];
  projects = startProjects(await hub.connect("orchestrator"), { saved: new Map(), usersOf: () => users, onAllowedCommands() {} });
  administrator = await hub.connectAdministrator();
  id = (await create(repo.folder)) as string;
  project = projects.get(id)!;
});
afterEach(async () => {
  await hub.stop();
  await repo.remove();
});
const create = (folder: string, name = "") => administrator.call("orchestrator/projects:calls.create", { name, folder });
const save = (changes: object) => administrator.call(`${id}:calls.save`, { name: "Project", allowedCommands: [], ownFolders: true, ...changes });

test("a project is a folder with a repo, and has the name of the folder and its branch", async () => {
  const { name, outputs } = (await administrator.get(id)) as LiveObject;
  expect(name).toBe("project");
  expect(outputs).toMatchObject({ folder: { value: repo.folder }, branch: { value: "main" }, allowedCommands: { value: [] }, ownFolders: { value: true } });
});

test("a folder that cannot be a project is refused with the reason", async () => {
  await mkdir(join(repo.folder, "inside"));
  await repo.write("secret.txt", "Not for Git", join(repo.folder, "..", "without"));
  await repo.git(["init", "--quiet", "../begun"]);
  await repo.write("secret.txt", "Not for Git", join(repo.folder, "..", "begun"));
  await expect(create(join(repo.folder, "inside"))).rejects.toThrow("inside a repo");
  await expect(create(join(repo.folder, "..", "without"))).rejects.toThrow("files that are not in Git");
  expect(existsSync(join(repo.folder, "..", "without", ".git"))).toBe(false);
  await expect(create(join(repo.folder, "..", "begun"))).rejects.toThrow("files that are not in Git");
  await expect(create(join(repo.folder, "..", "missing", "deeper"))).rejects.toThrow("There is no folder");
  await expect(create(join(repo.folder, "new"))).rejects.toThrow("inside a repo");
  expect(existsSync(join(repo.folder, "new"))).toBe(false);
  await expect(create("project")).rejects.toThrow("whole path");
  await expect(create(repo.folder)).rejects.toThrow("has this folder already");
  // Git cannot read it, which does not mean that there is no repo.
  await repo.write(".git", "gitdir: nowhere", join(repo.folder, "..", "broken"));
  await expect(create(join(repo.folder, "..", "broken"))).rejects.toThrow("Git could not do it");
});

test("a project can begin with a folder that is not there, an empty one, or a repo without a commit", async () => {
  const beside = (name: string) => join(repo.folder, "..", name);
  await mkdir(beside("empty"));
  await repo.git(["init", "--quiet", "-b", "trunk", "../begun"]);
  for (const [name, branch] of [["missing", "main"], ["empty", "main"], ["begun", "trunk"]] as const) {
    const made = projects.get((await create(beside(name))) as string)!;
    expect(made).toMatchObject({ name, folder: beside(name), branch });
    // The first task works as in any other project.
    const place = await made.placeFor("task-1");
    await repo.write("first.txt", "The first file", place.folder);
    expect(await made.commit(place, "Begin", "Developer 1")).toBe(true);
    expect(await made.finish(place, "Task 1")).toEqual({ conflicts: [] });
    expect(await repo.read("first.txt", beside(name))).toBe("The first file");
  }
});

test("files that are not in Git are shown first, and then put in the first commit, without those that Git ignores", async () => {
  const beside = (name: string) => join(repo.folder, "..", name);
  const look = (name: string) => administrator.call("orchestrator/projects:calls.look", { folder: beside(name) }) as Promise<{ files: string[]; count: number; agreed: string }>;
  await repo.git(["init", "--quiet", "-b", "trunk", "../begun"]);
  for (const [name, branch] of [["files", "main"], ["begun", "trunk"]] as const) {
    await repo.write(".gitignore", ".env\n", beside(name));
    await repo.write(".env", "A password", beside(name));
    await repo.write("src/ø [1].txt", "Some text", beside(name));
    const seen = await look(name);
    expect(seen).toMatchObject({ files: [".gitignore", "src/ø [1].txt"], count: 2 });
    expect(existsSync(join(beside(name), ".git"))).toBe(name === "begun");
    // One more that nobody has seen.
    await repo.write("later.txt", "Later", beside(name));
    const makeIt = (agreed: string) => administrator.call("orchestrator/projects:calls.create", { name: "", folder: beside(name), files: agreed });
    await expect(makeIt(seen.agreed)).rejects.toThrow("other files");
    expect(existsSync(join(beside(name), ".git"))).toBe(name === "begun");
    const made = projects.get((await makeIt((await look(name)).agreed)) as string)!;
    expect(made.branch).toBe(branch);
    expect(await repo.git(["-c", "core.quotePath=false", "ls-tree", "-r", "--name-only", "HEAD"], beside(name))).toBe(".gitignore\nlater.txt\nsrc/ø [1].txt");
    expect(await repo.git(["status", "--porcelain"], beside(name))).toBe("");
  }
  expect(await look("project")).toMatchObject({ count: 0 });
  expect(await look("missing")).toMatchObject({ count: 0 });
});

test("a folder with another repo in it is refused, since Git would leave out what is in that one", async () => {
  const outer = join(repo.folder, "..", "outer");
  await mkdir(outer);
  await repo.write("a.txt", "Beside it", outer);
  await repo.git(["clone", "--quiet", repo.folder, join(outer, "inner")]);
  await expect(administrator.call("orchestrator/projects:calls.look", { folder: outer })).rejects.toThrow("inner has a repo of its own");
});

test("only an administrator makes and changes projects, and one that is used stays", async () => {
  const browser = await hub.connect("browser-1");
  await expect(browser.call("orchestrator/projects:calls.create", { name: "", folder: repo.folder })).rejects.toThrow("needs the access level Change");
  await expect(browser.call("orchestrator/projects:calls.look", { folder: repo.folder })).rejects.toThrow("needs the access level Change");
  await expect(browser.call(`${id}:calls.save`, { name: "x", allowedCommands: ["format c:"], ownFolders: true })).rejects.toThrow("needs the access level Change");
  await save({ allowedCommands: [" bun test ", "bun test", ""] });
  expect(project.allowedCommands).toEqual(["bun test"]);
  users = ["Team 1"];
  await expect(administrator.call(`${id}:calls.remove`)).rejects.toThrow("used by Team 1");
  users = [];
  await administrator.call(`${id}:calls.remove`);
  expect(projects.get(id)).toBeUndefined();
  expect(existsSync(repo.folder)).toBe(true);
});

/** A task that has changed a file and is committed. */
async function doneTask(task: string, text: string, file = "a.txt"): Promise<TaskPlace> {
  const place = await project.placeFor(task);
  await repo.write(file, text, place.folder);
  expect(await project.commit(place, `Change ${file}`, "Developer 1")).toBe(true);
  return place;
}

test("each task has a folder and a branch of its own, beside the project", async () => {
  const [first, second] = await Promise.all([doneTask("task-1", "one\ntwo\nTHREE\n"), project.placeFor("task-2")]);
  expect(first).toEqual({ folder: join(repo.folder, "..", "project-tasks", "task-1"), branch: "agents/task-1" });
  expect(await repo.read("a.txt", second.folder)).toBe("one\ntwo\nthree\n");
  expect(await repo.read("a.txt")).toBe("one\ntwo\nthree\n");
  expect(await repo.git(["log", "-1", "--format=%an: %s", "agents/task-1"])).toBe("Developer 1: Change a.txt");
  expect(await project.changes(first)).toContain("-three\n+THREE");
  // Asked for again, such as after a restart, it is the same one with what is in it.
  expect(await project.placeFor("task-1")).toEqual(first);
  expect(await repo.read("a.txt", first.folder)).toContain("THREE");
  expect(await project.commit(first, "Nothing", "Developer 1")).toBe(false);
});

test("an approved task is merged into the main branch of the folder, and its place is gone", async () => {
  const place = await doneTask("task-1", "one\ntwo\nTHREE\n");
  await repo.commit("b.txt", "By somebody else\n");
  expect(await project.finish(place, "Task 1: three in capitals")).toEqual({ conflicts: [] });
  expect(await repo.read("a.txt")).toContain("THREE");
  expect(await repo.git(["log", "-1", "--format=%an: %s"])).toBe("Agents 1: Task 1: three in capitals");
  expect(await repo.git(["branch", "--list", "agents/*"])).toBe("");
  expect(existsSync(place.folder)).toBe(false);
});

test("a task that cannot be merged gets both versions in its folder, and the main branch stays as it is", async () => {
  const place = await doneTask("task-1", "one\ntwo\nthree of the task\n");
  await repo.commit("a.txt", "one\ntwo\nthree of the owner\n");
  expect(await project.finish(place, "Task 1")).toEqual({ conflicts: ["a.txt"] });
  expect(await repo.read("a.txt")).toBe("one\ntwo\nthree of the owner\n");
  const marked = await repo.read("a.txt", place.folder);
  expect(marked).toContain("three of the task");
  expect(marked).toContain("three of the owner");
  // It is not taken as solved while the marks are there.
  await expect(project.commit(place, "Solved", "Developer 1")).rejects.toThrow("marks of a conflict: a.txt");
  await repo.write("a.txt", "one\ntwo\nthree of the task\n>>>>>>> main\n", place.folder);
  await expect(project.commit(place, "Solved", "Developer 1")).rejects.toThrow("marks of a conflict: a.txt");
  await repo.write("a.txt", "one\ntwo\nthree of both\n", place.folder);
  expect(await project.commit(place, "Solved", "Developer 1")).toBe(true);
  expect(await project.finish(place, "Task 1")).toEqual({ conflicts: [] });
  expect(await repo.read("a.txt")).toBe("one\ntwo\nthree of both\n");
});

test("nothing is merged over what the owner has not committed, nor into another branch", async () => {
  const place = await doneTask("task-1", "one\ntwo\nTHREE\n");
  await repo.write("a.txt", "The owner is writing\n");
  await expect(project.finish(place, "Task 1")).rejects.toThrow("could not be merged into main");
  expect(await repo.read("a.txt")).toBe("The owner is writing\n");
  await repo.git(["checkout", "--quiet", "--", "a.txt"]);
  await repo.git(["checkout", "--quiet", "-b", "other"]);
  await expect(project.finish(place, "Task 1")).rejects.toThrow("the branch other checked out, and not main");
  await repo.git(["checkout", "--quiet", "main"]);
  expect(await project.finish(place, "Task 1")).toEqual({ conflicts: [] });
});

test("a place with changes that are not committed is never removed", async () => {
  const place = await doneTask("task-1", "one\ntwo\nTHREE\n");
  await repo.write("new.txt", "Not committed", place.folder);
  expect(await project.finish(place, "Task 1")).toEqual({ conflicts: [] });
  expect(await repo.read("a.txt")).toContain("THREE");
  expect(await repo.read("new.txt", place.folder)).toBe("Not committed");
});

test("hooks that a repo brings along are not run", async () => {
  const place = await project.placeFor("task-1");
  await repo.write("hooks/pre-commit", "#!/bin/sh\necho 1 > ran.txt\n", place.folder);
  await repo.git(["config", "core.hooksPath", "hooks"]);
  await project.commit(place, "With a hook", "Developer 1");
  await project.finish(place, "Task 1");
  expect(existsSync(join(place.folder, "ran.txt"))).toBe(false);
  expect(existsSync(join(repo.folder, "ran.txt"))).toBe(false);
});

test("with a shared folder, a task works in the folder of the project, and nothing is committed or merged", async () => {
  await save({ ownFolders: false });
  const place = await project.placeFor("task-1");
  expect(place).toEqual({ folder: repo.folder });
  await repo.write("a.txt", "one\ntwo\nTHREE\n");
  expect(await project.commit(place, "Change", "Developer 1")).toBe(false);
  expect(await project.changes(place)).toContain("+THREE");
  expect(await project.finish(place, "Task 1")).toEqual({ conflicts: [] });
  expect(await repo.git(["log", "--format=%s"])).toBe("a.txt");
});
