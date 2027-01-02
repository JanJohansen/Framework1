import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { until } from "@f1/orchestrator-sdk/testing";
import { tryTeam, type TriedTeam } from "./tried-team.ts";

/* One developer and the board, with a harness that does what the test says and a real repo. */

let tried: TriedTeam;
let developer: string;
beforeEach(async () => {
  tried = await tryTeam({ plan: 1 });
  [developer] = tried.keys as [string];
});
afterEach(() => tried.stop());

const task = "orchestrator/task-1";
const request = (text = "Say hello\n\nIn a new file.") => tried.call(`${tried.team}:calls.request`, { text }) as Promise<string>;
const addTask = (title: string, more: object = {}) => tried.call(`${tried.team}:calls.addTask`, { title, description: "What it must fulfil", ready: true, ...more }) as Promise<string>;
/** The developer writes a file in its folder and says that it is done. */
async function develop(text = "Hello\n", session = 1) {
  const { folder } = await tried.session(developer, session);
  await tried.repo.write("hello.txt", text, folder);
  expect(await tried.report(developer, "done", "hello.txt says hello")).not.toHaveProperty("failed");
  return folder as string;
}

test("a user request goes over the board to one agent, is approved and merged, and is then finished", async () => {
  const id = await request();
  expect(id).toBe("orchestrator/request-1");
  const begun = await tried.session(developer);
  expect(begun.text).toStartWith("Task 1: Say hello\n\nSay hello\n\nIn a new file.");
  expect(begun.instructions).toContain("“In development”");
  expect(begun.tools.map(({ name }: { name: string }) => name)).toEqual(["report", "ask_person"]);
  expect(await tried.outputs(task)).toMatchObject({ column: "in-development", member: `orchestrator/${developer}`, request: id, madeBy: "person", branch: "agents/task-1", folder: begun.folder });
  expect(await tried.outputs(id)).toMatchObject({ state: "working" });

  const folder = await develop();
  await tried.untilOutput(task, "column", "for-approval");
  const waiting = await tried.outputs(task);
  expect(waiting.member).toBeUndefined();
  expect(waiting).toMatchObject({ result: "hello.txt says hello", notes: [{ from: "Developer", text: "hello.txt says hello" }] });
  expect(await tried.call(`${task}:calls.changes`)).toContain("+Hello");
  expect(existsSync(`${tried.repo.folder}/hello.txt`)).toBe(false);

  await tried.answer("task-1-approval", "approve");
  await tried.untilOutput(task, "column", "done");
  await tried.untilOutput(id, "state", "finished");
  expect(await tried.repo.read("hello.txt")).toBe("Hello\n");
  expect(existsSync(folder)).toBe(false);
  expect(await tried.questions()).toEqual([]);
});

test("a task that is sent back has the comment, and is developed again in the same folder", async () => {
  await request();
  const folder = await develop();
  await tried.answer("task-1-approval", "back", "Say it in Danish");
  const again = await tried.session(developer, 2);
  expect(again.folder).toBe(folder);
  expect(again.text).toContain("- Developer: hello.txt says hello\n- The person sent it back: Say it in Danish");
  await develop("Hej\n", 2);
  await tried.answer("task-1-approval", "approve");
  await tried.untilOutput(task, "column", "done");
  expect(await tried.repo.read("hello.txt")).toBe("Hej\n");
});

test("tasks wait for the agent, and are taken in their order", async () => {
  await addTask("First");
  await addTask("Second");
  const described = await addTask("Third", { ready: false });
  await tried.session(developer);
  await tried.settle();
  expect(harnessSessions()).toBe(1);
  expect(await tried.outputs("orchestrator/task-2")).toMatchObject({ column: "ready" });
  expect(await tried.outputs(described)).toMatchObject({ column: "pending" });
  await tried.report(developer, "done");
  expect((await tried.session(developer, 2)).text).toContain("Task 2: Second");
  await tried.report(developer, "done");
  await tried.untilOutput("orchestrator/task-2", "column", "for-approval");
  await tried.settle();
  expect(harnessSessions()).toBe(2);
  await tried.call(`${described}:calls.save`, { title: "Third, described", description: "Now it is clear" });
  await tried.call(`${described}:calls.move`, { column: "ready" });
  expect((await tried.session(developer, 3)).text).toContain("Task 3: Third, described\n\nNow it is clear");
});
const harnessSessions = () => tried.harness.given("startSession").length;

test("an approved task that cannot be merged goes back with both versions", async () => {
  await request();
  const { folder } = await tried.session(developer);
  await tried.repo.write("a.txt", "one\ntwo\nthree of the task\n", folder);
  await tried.report(developer, "done");
  await until(async () => (await tried.questions()).includes("task-1-approval"));
  await tried.repo.commit("a.txt", "one\ntwo\nthree of the owner\n");
  await tried.answer("task-1-approval", "approve");
  const again = await tried.session(developer, 2);
  expect(again.text).toContain("F1 sent it back: It was approved, but main has been changed in the same places");
  expect(await tried.repo.read("a.txt", folder)).toContain("<<<<<<<");
  // While the marks are there, it cannot be reported as done.
  expect(await tried.report(developer, "done")).toMatchObject({ failed: true, text: expect.stringContaining("a.txt") });
  await tried.repo.write("a.txt", "one\ntwo\nthree of both\n", folder);
  await tried.report(developer, "done");
  await tried.answer("task-1-approval", "approve");
  await tried.untilOutput(task, "column", "done");
  expect(await tried.repo.read("a.txt")).toBe("one\ntwo\nthree of both\n");
});

test("when it cannot be merged because of the folder of the project, the person is told and it stays", async () => {
  await request();
  await develop();
  await tried.repo.git(["checkout", "--quiet", "-b", "other"]);
  await expect(tried.answer("task-1-approval", "approve")).rejects.toThrow("the branch other checked out");
  expect(await tried.outputs(task)).toMatchObject({ column: "for-approval" });
  await tried.repo.git(["checkout", "--quiet", "main"]);
  await tried.answer("task-1-approval", "approve");
  await tried.untilOutput(task, "column", "done");
});

test("an agent that cannot go on, or stops without a word, waits for a person", async () => {
  await request();
  await tried.session(developer);
  await tried.report(developer, "stuck", "The file is locked");
  await tried.untilOutput(task, "hold", "Developer cannot go on: The file is locked");
  await tried.answer("task-1-stopped", "go-on", "I have unlocked it");
  await until(() => tried.harness.given("send").length === 1);
  expect(tried.harness.given("send")[0]).toMatchObject({ key: developer, text: "I have unlocked it" });
  expect((await tried.outputs(task)).hold).toBeUndefined();
  // It is told twice that nobody knows whether it is finished.
  for (const count of [2, 3]) {
    tried.harness.set(developer, { status: "free" });
    await until(() => tried.harness.given("send").length === count);
    expect(tried.harness.given("send")[count - 1]!.text).toContain("you have not used the tool report");
  }
  tried.harness.set(developer, { status: "free" });
  await tried.untilOutput(task, "hold", "Developer stops without saying whether it is finished");
  expect(await tried.outputs(task)).toMatchObject({ column: "in-development", member: `orchestrator/${developer}` });
});

test("a person who interrupts an agent is not disturbed by F1, and it goes on when it is told something", async () => {
  await request();
  await tried.session(developer);
  await tried.call(`orchestrator/${developer}:calls.interrupt`);
  await tried.untilOutput(task, "hold", "A person interrupted Developer");
  await tried.settle();
  expect(tried.harness.given("send")).toEqual([]);
  await tried.call(`orchestrator/${developer}:calls.send`, { text: "Use English" });
  await until(async () => (await tried.outputs(task)).hold === undefined);
  await develop();
  await tried.untilOutput(task, "column", "for-approval");
});

test("an agent can ask a person, and waits for the answer", async () => {
  await request();
  await tried.session(developer);
  const answer = tried.harness.use(developer, "ask_person", { question: "Which language?" });
  await until(async () => (await tried.questions()).length === 1);
  const [question] = (await tried.questions()) as [string];
  expect(await tried.outputs(`orchestrator/question-${question}`)).toMatchObject({ text: "Which language?" });
  await tried.answer(question, "answer", "English");
  expect(await answer).toEqual({ text: "English" });
  // A question is taken back when nobody waits for the answer.
  const next = tried.harness.use(developer, "ask_person", { question: "Are you sure?" });
  await until(async () => (await tried.questions()).length === 1);
  await tried.call(`orchestrator/${developer}:calls.interrupt`);
  expect(await next).toMatchObject({ failed: true });
  await until(async () => (await tried.questions()).join() === "task-1-stopped");
});

test("only the harness of an agent reports for it", async () => {
  await request();
  await tried.session(developer);
  const given = { agent: `made-up/agent/${developer}`, tool: "report", given: { outcome: "done", result: "Mine" } };
  await expect(tried.call("orchestrator/agent-tools:calls.use", given)).rejects.toThrow("Only the harness");
  expect(await tried.report(developer, "back")).toMatchObject({ failed: true, text: expect.stringContaining("nobody before you") });
  expect(await tried.report(developer, "perhaps")).toMatchObject({ failed: true });
  expect(await tried.outputs(task)).toMatchObject({ column: "in-development" });
});

test("a task that is moved is taken from its agent, and only approving makes it done", async () => {
  await request();
  await tried.session(developer);
  await expect(tried.call(`${task}:calls.move`, { column: "done" })).rejects.toThrow("Approve it instead");
  await expect(tried.call(`${task}:calls.approve`)).rejects.toThrow("not finished yet");
  await tried.call(`${task}:calls.move`, { column: "pending" });
  expect(tried.harness.given("interrupt")).toHaveLength(1);
  const moved = await tried.outputs(task);
  expect(moved).toMatchObject({ column: "pending" });
  expect(moved.member).toBeUndefined();
  expect(await tried.report(developer, "done")).toMatchObject({ failed: true, text: expect.stringContaining("no task") });
});

test("a task and a user request can be removed, and a team only when nothing is left to do", async () => {
  const id = await request();
  await tried.session(developer);
  await expect(tried.call(`${tried.team}:calls.remove`)).rejects.toThrow("still has work to do: User request 1, Task 1");
  await expect(tried.call(`${tried.project}:calls.remove`)).rejects.toThrow("used by Team 1");
  await expect(tried.call(`orchestrator/${developer}:calls.remove`)).rejects.toThrow("belongs to a team");
  await tried.call(`${id}:calls.remove`);
  await expect(tried.outputs(task)).rejects.toThrow();
  await tried.call(`${tried.team}:calls.remove`);
  await until(() => tried.harness.given("end").length === 1);
});

test("a command that is always allowed is on the list of the project, for all of its agents and later tasks", async () => {
  await request();
  await tried.session(developer);
  tried.harness.set(developer, { allowedCommands: ["bun test"] });
  await tried.untilOutput(tried.project, "allowedCommands", ["bun test"]);
  await tried.call(`${tried.project}:calls.save`, { name: "Practice", allowedCommands: ["bun test", "bun run test"], ownFolders: true });
  await until(() => tried.harness.given("setAllowedCommands").length === 1);
  expect(tried.harness.given("setAllowedCommands")[0]!.commands).toEqual(["bun test", "bun run test"]);
  await tried.report(developer, "done");
  await addTask("Another");
  expect((await tried.session(developer, 2)).allowedCommands).toEqual(["bun test", "bun run test"]);
});

test("the log knows which task an entry is about", async () => {
  await request();
  const { session } = await tried.session(developer);
  tried.harness.tell(developer, { id: "e1", type: "message", from: "agent", title: "I begin", text: "I begin", start: 1000, end: 1000 }, session);
  await until(async () => ((await tried.call("orchestrator/log:calls.read", { task })) as { entries: unknown[] }).entries.length === 1);
});

test("what is changed after the last report must be looked at before it is merged", async () => {
  await request();
  const folder = await develop();
  await tried.untilOutput(task, "column", "for-approval");
  await tried.repo.write("later.txt", "Nobody has seen this\n", folder);
  await expect(tried.call(`${task}:calls.approve`)).rejects.toThrow("changed since");
  expect(await tried.outputs(task)).toMatchObject({ column: "for-approval" });
  expect(await tried.call(`${task}:calls.changes`)).toContain("Nobody has seen this");
  await tried.call(`${task}:calls.approve`);
  expect(await tried.repo.read("later.txt")).toBe("Nobody has seen this\n");
});

test("a task keeps its folder when the project changes to a shared one, and is still merged", async () => {
  await request();
  const folder = await develop();
  await tried.call(`${tried.project}:calls.save`, { name: "Practice", allowedCommands: [], ownFolders: false });
  await tried.answer("task-1-approval", "back", "Say it in Danish");
  expect((await tried.session(developer, 2)).folder).toBe(folder);
  await develop("Hej\n", 2);
  await tried.answer("task-1-approval", "approve");
  await tried.untilOutput(task, "column", "done");
  expect(await tried.repo.read("hello.txt")).toBe("Hej\n");
});

test("a task whose conflict is not solved can be moved", async () => {
  await request();
  const { folder } = await tried.session(developer);
  await tried.repo.write("a.txt", "one\ntwo\nthree of the task\n", folder);
  await tried.report(developer, "done");
  await tried.untilOutput(task, "column", "for-approval");
  await tried.repo.commit("a.txt", "one\ntwo\nthree of the owner\n");
  await tried.answer("task-1-approval", "approve");
  await tried.session(developer, 2);
  await tried.call(`${task}:calls.move`, { column: "pending" });
  expect(await tried.outputs(task)).toMatchObject({ column: "pending" });
  expect(await tried.repo.read("a.txt", folder)).toContain("<<<<<<<");
});

test("the last tokens of a session are counted, and those of an agent without a task", async () => {
  await request();
  await tried.session(developer);
  tried.harness.set(developer, { tokensUsed: 100 });
  await tried.untilOutput(task, "tokensUsed", 100);
  await tried.harness.use(developer, "report", { outcome: "done", result: "Ready" });
  await tried.untilOutput(task, "column", "for-approval");
  tried.harness.set(developer, { tokensUsed: 150, status: "free" });
  await tried.untilOutput(task, "tokensUsed", 150);
  await tried.call(`${task}:calls.approve`);
  await tried.call(`orchestrator/${developer}:calls.stop`);
  await tried.call(`orchestrator/${developer}:calls.send`, { text: "What did you do?" });
  tried.harness.set(developer, { tokensUsed: 40 });
  await tried.untilOutput("orchestrator/usage", "tokens", 190);
  expect(await tried.outputs(task)).toMatchObject({ tokensUsed: 150 });
});

test("an agent of a team that is stopped cannot be told anything", async () => {
  await request();
  await tried.session(developer);
  await tried.call(`${tried.team}:calls.stop`);
  await expect(tried.call(`orchestrator/${developer}:calls.send`, { text: "Go on anyway" })).rejects.toThrow("team is stopped");
  expect(tried.harness.given("send")).toEqual([]);
});

test("stopping a team also stops an agent that is just being started", async () => {
  await request();
  await tried.untilOutput(task, "member", `orchestrator/${developer}`);
  await tried.call(`${tried.team}:calls.stop`);
  await until(async () => (await tried.outputs(task)).folder !== undefined);
  await tried.settle();
  // It was not begun, or was interrupted at once.
  expect(tried.harness.given("interrupt").length).toBe(tried.harness.given("startSession").length);
  await tried.call(`${tried.team}:calls.goOn`);
  await until(() => tried.harness.given("startSession").length + tried.harness.given("send").length > tried.harness.given("interrupt").length);
});
