import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { until } from "@f1/orchestrator-sdk/testing";
import { tryTeam, type TriedTeam } from "./tried-team.ts";

/** Stands for one such as `bun install`. It writes beside the folders of the tasks which ones it has been run in, and fails or waits when a file there says so. */
const command = "bun prepare.ts";
const script = `import { appendFileSync, existsSync } from "node:fs";
import { basename } from "node:path";
while (existsSync("../wait")) await Bun.sleep(10);
if (existsSync("../fail")) { console.error("No such package"); process.exit(1); }
appendFileSync("../ran.txt", basename(process.cwd()) + "\\n");
`;

let tried: TriedTeam;
let developer: string;
let tasks: string;
beforeEach(async () => {
  tried = await tryTeam({ plan: 1 });
  developer = tried.keys[0]!;
  tasks = join(tried.repo.folder, "..", "project-tasks");
  await mkdir(tasks);
  await tried.repo.commit("prepare.ts", script);
  await save({});
});
afterEach(() => tried.stop());

const save = (changes: object) => tried.call(`${tried.project}:calls.save`, { name: "Practice", allowedCommands: [], ownFolders: true, newFolderCommand: command, ...changes });
const request = () => tried.call(`${tried.team}:calls.request`, { text: "Change a.txt" });
const ran = async () => (existsSync(join(tasks, "ran.txt")) ? (await Bun.file(join(tasks, "ran.txt")).text()).trim().split("\n") : []);
const task = "orchestrator/task-1";

test("the command is run in a new folder before the agent begins, and not again when the task comes back", async () => {
  await request();
  await tried.session(developer);
  expect(await ran()).toEqual(["task-1"]);
  expect((await tried.outputs(task)).preparing ?? null).toBeNull();
  await tried.report(developer, "done");
  await tried.answer("task-1-approval", "back", "Once more");
  await tried.session(developer, 2);
  expect(await ran()).toEqual(["task-1"]);
});

test("when it fails, a person sees what it said, and it is run again when the task goes on", async () => {
  await Bun.write(join(tasks, "fail"), "");
  await request();
  await until(async () => (await tried.questions()).includes("task-1-stopped"));
  const { text } = await tried.outputs("orchestrator/question-task-1-stopped");
  expect(text).toContain(command);
  expect(text).toContain("No such package");
  expect(tried.harness.given("startSession")).toEqual([]);
  await rm(join(tasks, "fail"));
  await tried.answer("task-1-stopped", "go-on");
  await tried.session(developer);
  expect(await ran()).toEqual(["task-1"]);
});

test("the page is told while it runs, and stopping the team ends it", async () => {
  await Bun.write(join(tasks, "wait"), "");
  await request();
  await tried.untilOutput(task, "preparing", command);
  await tried.call(`${tried.team}:calls.stop`);
  await until(async () => ((await tried.outputs(task)).preparing ?? null) === null);
  await rm(join(tasks, "wait"));
  await tried.settle();
  expect(await ran()).toEqual([]);
  expect(await tried.questions()).toEqual([]);
  expect(tried.harness.given("startSession")).toEqual([]);
  await tried.call(`${tried.team}:calls.goOn`);
  await tried.session(developer);
  expect(await ran()).toEqual(["task-1"]);
});

test("a task that is removed while it runs is not begun", async () => {
  await Bun.write(join(tasks, "wait"), "");
  await request();
  await tried.untilOutput(task, "preparing", command);
  await tried.call(`${task}:calls.remove`);
  // Windows lets nobody remove the folder before the command in it has ended.
  await until(() => rm(join(tasks, "task-1"), { recursive: true, force: true }).then(() => true, () => false));
  await rm(join(tasks, "wait"));
  await tried.settle();
  expect(await ran()).toEqual([]);
  expect(tried.harness.given("startSession")).toEqual([]);
});

test("it is not run in a folder that tasks share, since that one is not new", async () => {
  await save({ ownFolders: false });
  await request();
  await tried.session(developer);
  expect(existsSync(join(tried.repo.folder, "..", "ran.txt"))).toBe(false);
});

test("an agent that a person stops meanwhile does not begin before the task goes on", async () => {
  await Bun.write(join(tasks, "wait"), "");
  await request();
  await tried.untilOutput(task, "preparing", command);
  await tried.call(`orchestrator/${developer}:calls.stop`);
  await until(async () => (await tried.questions()).includes("task-1-stopped"));
  await until(async () => ((await tried.outputs(task)).preparing ?? null) === null);
  await rm(join(tasks, "wait"));
  await tried.settle();
  expect(await ran()).toEqual([]);
  expect(tried.harness.given("startSession")).toEqual([]);
});
