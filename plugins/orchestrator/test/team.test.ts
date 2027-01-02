import { afterEach, beforeEach, expect, test } from "bun:test";
import { until } from "@f1/orchestrator-sdk/testing";
import { tryTeam, type TriedTeam } from "./tried-team.ts";

/* The whole team for software, with a harness that does what the test says and a real repo. */

let tried: TriedTeam;
let manager: string;
let developer1: string;
let developer2: string;
let tester: string;
async function begin(settings?: Record<string, unknown>) {
  await tried?.stop();
  tried = await tryTeam({ plan: 0, ...(settings && { settings }) });
  [manager, developer1, developer2, tester] = tried.keys as [string, string, string, string];
}
beforeEach(() => begin());
afterEach(async () => {
  await tried.stop();
  tried = undefined as never;
});

const task = (number: number) => `orchestrator/task-${number}`;
const request = (text = "Count several files, and lines") => tried.call(`${tried.team}:calls.request`, { text }) as Promise<string>;
const addTask = (title: string) => tried.call(`${tried.team}:calls.addTask`, { title, description: "What it must fulfil", ready: true }) as Promise<string>;
const give = (title: string, more: object = {}) => tried.harness.use(manager, "give_task", { title, description: `All about ${title}`, ...more });
const sessionsOf = (key: string) => tried.harness.given("startSession").filter((given) => given.key === key).length;
const sent = (key: string) => tried.harness.given("send").filter((given) => given.key === key);
const toolsOf = async (key: string) => (await tried.session(key)).tools.map(({ name }: { name: string }) => name);

test("the project manager refines a user request into tasks, which two developers do at the same time", async () => {
  const id = await request();
  const refining = await tried.session(manager);
  expect(refining.text).toContain("User request 1, from a person:\n\nCount several files, and lines");
  expect(refining.instructions).toContain("- Developer 1, a careful software developer: Writes and changes code.");
  expect(refining.instructions).not.toContain("Tester");
  expect(await toolsOf(manager)).toEqual(["report", "ask_person", "list_colleagues", "ask", "give_task"]);
  expect(await tried.outputs(id)).toMatchObject({ state: "refining", member: `orchestrator/${manager}` });

  expect((await give("Several files")).text).toContain("Task 1 has been made");
  await give("Lines");
  await give("The README", { after: [1, 2] });
  expect(await tried.outputs(task(1))).toMatchObject({ request: id, madeBy: `orchestrator/${manager}`, description: "All about Several files" });
  const first = await tried.session(developer1);
  expect(first.text).toContain("Task 1: Several files");
  expect(first.instructions).toContain("Project manager made this task");
  expect(await toolsOf(developer1)).toEqual(["report", "ask_person", "list_colleagues", "ask"]);
  expect((await tried.session(developer2)).text).toContain("Task 2: Lines");
  await tried.report(manager, "done", "Three tasks");
  await tried.untilOutput(id, "state", "working");
  expect(await tried.outputs(task(3))).toMatchObject({ column: "ready", waitsFor: [task(1), task(2)] });
});

test("a tester gets what a developer reports, and what is sent back goes to the same developer", async () => {
  await addTask("Several files");
  await tried.session(developer1);
  await tried.report(developer1, "done", "It takes several files");
  const testing = await tried.session(tester);
  expect(testing.text).toContain("- Developer 1: It takes several files");
  await tried.report(tester, "back", "A file that is missing stops it");
  const again = await tried.session(developer1, 2);
  expect(again.text).toContain("- Tester sent it back: A file that is missing stops it");
  expect(sessionsOf(developer2)).toBe(0);
  await tried.report(developer1, "done");
  await tried.session(tester, 2);
  await tried.report(tester, "done", "It does what it should");
  await tried.untilOutput(task(1), "column", "for-approval");
});

test("a task that agents have sent back three times waits for a person", async () => {
  await addTask("Several files");
  for (const round of [1, 2, 3]) {
    await tried.session(developer1, round);
    await tried.report(developer1, "done");
    await tried.session(tester, round);
    await tried.report(tester, "back", "Still wrong");
  }
  await tried.untilOutput(task(1), "hold", "It has been sent back 3 times, the last time by Tester: Still wrong");
  await tried.settle();
  expect(sessionsOf(developer1)).toBe(3);
  await tried.answer("task-1-stopped", "go-on", "The missing file is not important");
  expect((await tried.session(developer1, 4)).text).toContain("- The person: The missing file is not important");
});

test("a task waits for the ones that must be done first", async () => {
  await request();
  await tried.session(manager);
  await give("One");
  await give("Two", { after: ["Task 1"] });
  await tried.report(manager, "done");
  await tried.session(developer1);
  await tried.settle();
  expect(sessionsOf(developer2)).toBe(0);
  await tried.report(developer1, "done");
  await tried.session(tester);
  await tried.report(tester, "done");
  await tried.answer("task-1-approval", "approve");
  await until(() => sessionsOf(developer1) + sessionsOf(developer2) === 2);
  await tried.untilOutput(task(2), "column", "in-development");
});

test("only those who may give work can, and what they give must make sense", async () => {
  await request();
  await tried.session(manager);
  await give("One");
  expect(await give("One")).toMatchObject({ failed: true, text: expect.stringContaining("Task 1 has this title already") });
  expect(await give("Two", { after: [7] })).toMatchObject({ failed: true, text: expect.stringContaining("no task 7") });
  await tried.session(developer1);
  const refused = await tried.harness.use(developer1, "give_task", { title: "For somebody else", description: "It" });
  expect(refused).toMatchObject({ failed: true, text: expect.stringContaining("may not give work") });
  expect(await tried.harness.use(tester, "ask", { colleague: "Project manager", question: "What is it?" })).toMatchObject({ failed: true, text: expect.stringContaining("cannot reach Project manager. You can ask Developer 1, Developer 2") });
  await tried.report(manager, "done");
  expect(await give("Two")).toMatchObject({ failed: true, text: expect.stringContaining("no user request") });
});

test("a user request without tasks is only finished when the project manager means it", async () => {
  const id = await request("What does the program do?");
  await tried.session(manager);
  expect(await tried.report(manager, "done", "It counts words")).toMatchObject({ failed: true, text: expect.stringContaining("no task") });
  expect(await tried.report(manager, "done", "It counts words")).not.toHaveProperty("failed");
  await tried.untilOutput(id, "state", "finished");
  expect(await tried.outputs(id)).toMatchObject({ result: "It counts words" });
});

test("an agent asks a colleague that is free, in the conversation that it has", async () => {
  await request();
  const { session } = await tried.session(manager);
  await give("One");
  await tried.report(manager, "done");
  await tried.session(developer1);
  expect((await tried.harness.use(developer1, "list_colleagues")).text).toBe("- Project manager, a project manager for software: free. Refines user requests into tasks, and answers what a task means.\n- Tester, a thorough tester of software: free. Tries a result against what its task says, and tells what is wrong.");
  tried.harness.tell(manager, { id: "old", type: "message", from: "agent", title: "Old", text: "Something from before", start: 1, end: 1 }, session);
  const answer = tried.harness.use(developer1, "ask", { colleague: "project manager", question: "Does an empty last line count?" });
  await until(() => sent(manager).length === 1);
  expect(sent(manager)[0]).toMatchObject({ from: "Developer 1", text: expect.stringContaining("Does an empty last line count?") });
  tried.harness.set(manager, { tokensUsed: 500 });
  tried.harness.says(manager, "No, it does not");
  expect(await answer).toEqual({ text: "Project manager answers: No, it does not" });
  // What it took belongs to the task that it was asked about.
  await tried.untilOutput(task(1), "tokensUsed", 500);
  // It was no work that it must report.
  await tried.settle();
  expect(sent(manager)).toHaveLength(1);
});

test("a colleague that has work is asked when it is finished, before it gets something new", async () => {
  await addTask("One");
  await addTask("Two");
  await tried.session(developer1);
  await tried.report(developer1, "done");
  await tried.session(tester);
  await tried.session(developer2);
  const answer = tried.harness.use(developer2, "ask", { colleague: "Tester", question: "How do you test it?" });
  await tried.settle();
  expect(sent(tester)).toEqual([]);
  await addTask("Three");
  await tried.session(developer1, 2);
  await tried.report(developer1, "done");
  await tried.report(tester, "done");
  await until(() => sent(tester).length === 1);
  await tried.settle();
  expect(sessionsOf(tester)).toBe(1);
  tried.harness.says(tester, "With bun run test");
  expect((await answer).text).toContain("With bun run test");
  await tried.session(tester, 2);
});

test("one that has no conversation yet begins one with the question", async () => {
  await addTask("One");
  await tried.session(developer1);
  const answer = tried.harness.use(developer1, "ask", { colleague: "Tester", question: "How do you test it?" });
  const asked = await tried.session(tester);
  // It is asked about something there.
  expect(asked.folder).toBe((await tried.session(developer1)).folder);
  expect(asked.text).toStartWith("Developer 1 asks: How do you test it?");
  expect(asked.tools.map(({ name }: { name: string }) => name)).toEqual(["ask_person", "list_colleagues", "ask"]);
  tried.harness.says(tester, "By hand");
  expect((await answer).text).toContain("By hand");
});

test("two agents do not wait for each other", async () => {
  await addTask("One");
  await tried.session(developer1);
  const answer = tried.harness.use(developer1, "ask", { colleague: "Tester", question: "How do you test it?" });
  await tried.session(tester);
  expect(await tried.harness.use(tester, "ask", { colleague: "Developer 1", question: "What do you mean?" })).toMatchObject({ failed: true, text: expect.stringContaining("waits for you") });
  tried.harness.says(tester, "By hand");
  await answer;
});

test("nobody waits for a colleague that was interrupted, or for an answer that is not wanted any more", async () => {
  await addTask("One");
  await tried.session(developer1);
  const ask = () => tried.harness.use(developer1, "ask", { colleague: "Tester", question: "How do you test it?" });
  const first = ask();
  await tried.session(tester);
  await tried.call(`orchestrator/${tester}:calls.interrupt`);
  expect(await first).toMatchObject({ failed: true, text: expect.stringContaining("Tester stopped without an answer") });
  const second = ask();
  await until(() => sent(tester).length === 1);
  await tried.call(`orchestrator/${developer1}:calls.interrupt`);
  expect(await second).toMatchObject({ failed: true });
  await until(() => tried.harness.given("interrupt").filter(({ key }) => key === tester).length === 2);
});

test("only as many agents work at once as the setting says, and what was begun is finished first", async () => {
  await begin({ agentsAtOnce: 1 });
  await addTask("One");
  await addTask("Two");
  await tried.session(developer1);
  await tried.settle();
  expect(sessionsOf(developer2)).toBe(0);
  await tried.report(developer1, "done");
  await tried.session(tester);
  await tried.settle();
  expect(sessionsOf(developer1) + sessionsOf(developer2)).toBe(1);
  await tried.hub.configure("orchestrator/settings", { agentsAtOnce: 2 });
  await until(() => sessionsOf(developer1) + sessionsOf(developer2) === 2);
});

test("an agent that has handed over its task still counts until it is finished", async () => {
  await begin({ agentsAtOnce: 1 });
  await addTask("One");
  await tried.session(developer1);
  await tried.harness.use(developer1, "report", { outcome: "done", result: "It works" });
  await tried.untilOutput(task(1), "column", "testing");
  await tried.settle();
  expect(sessionsOf(tester)).toBe(0);
  tried.harness.set(developer1, { status: "free" });
  await tried.session(tester);
});

test("a task that has used its tokens stops and asks, and gets as many again", async () => {
  await begin({ tokensPerTask: 1000 });
  await addTask("One");
  await tried.session(developer1);
  tried.harness.set(developer1, { tokensUsed: 600 });
  await tried.untilOutput(task(1), "tokensUsed", 600);
  tried.harness.set(developer1, { tokensUsed: 1200 });
  await tried.untilOutput(task(1), "hold", "It has used 1,200 tokens, and may use 1,000");
  await until(() => tried.harness.given("interrupt").length === 1);
  await tried.answer("task-1-stopped", "go-on");
  await tried.untilOutput(task(1), "tokensAllowed", 2200);
  await until(() => sent(developer1).length === 1);
});

test("all teams stop when the tokens of the day are used, and go on when there are more", async () => {
  await begin({ tokensPerDay: 1000 });
  await addTask("One");
  await tried.session(developer1);
  tried.harness.set(developer1, { tokensUsed: 1000 });
  await tried.untilOutput(tried.team, "paused", true);
  await expect(tried.call(`${tried.team}:calls.goOn`)).rejects.toThrow("tokens of today have been used");
  await tried.hub.configure("orchestrator/settings", { tokensPerDay: 5000 });
  await until(() => tried.call(`${tried.team}:calls.goOn`).then(() => true, () => false));
  await until(() => sent(developer1).length === 1);
});

test("a task that has stopped does not go on while its team is stopped", async () => {
  await addTask("One");
  await tried.session(developer1);
  await tried.report(developer1, "stuck", "I do not know what a word is");
  await tried.call(`${tried.team}:calls.stop`);
  await expect(tried.answer("task-1-stopped", "go-on", "It is between spaces")).rejects.toThrow("The team is stopped");
  expect(sent(developer1)).toEqual([]);
  await tried.call(`${tried.team}:calls.goOn`);
  await tried.answer("task-1-stopped", "go-on", "It is between spaces");
  await until(() => sent(developer1).length === 1);
});

test("one button stops all, and everybody goes on afterwards", async () => {
  await addTask("One");
  await addTask("Two");
  await Promise.all([tried.session(developer1), tried.session(developer2)]);
  await tried.call(`${tried.team}:calls.stop`);
  await until(() => tried.harness.given("interrupt").length === 2);
  await addTask("Three");
  await tried.settle();
  expect(tried.harness.given("send")).toEqual([]);
  await tried.call(`${tried.team}:calls.goOn`);
  await until(() => tried.harness.given("send").length === 2);
  expect(await tried.questions()).toEqual([]);
});

test("after a restart of the orchestrator, everybody goes on with what they had", async () => {
  await request();
  await tried.session(manager);
  await give("One");
  const { folder } = await tried.session(developer1);
  await tried.restart();
  await until(async () => (await tried.administrator.get(`${tried.team}:online`)) === true);
  await tried.settle();
  expect([sessionsOf(manager), sessionsOf(developer1), sessionsOf(developer2)]).toEqual([1, 1, 0]);
  await until(async () => (await give("Two")).failed !== true);
  await tried.session(developer2);
  await tried.repo.write("one.txt", "One\n", folder);
  await tried.report(developer1, "done");
  await tried.session(tester);
  await tried.report(tester, "done");
  await tried.answer("task-1-approval", "approve");
  await tried.untilOutput(task(1), "column", "done");
  expect(await tried.repo.read("one.txt")).toBe("One\n");
});

test("an agent whose program was started again begins anew, in its folder and with what has been done", async () => {
  await request();
  await tried.session(manager);
  await give("One");
  const { folder } = await tried.session(developer1);
  for (const key of [manager, developer1]) tried.harness.set(key, { status: "free", session: null });
  expect((await tried.session(developer1, 2)).folder).toBe(folder);
  // Otherwise it would make the same tasks again.
  expect((await tried.session(manager, 2)).text).toContain("You have made these tasks for it already:\n- Task 1: One");
});

test("a task that was merged right before F1 stopped is only marked as done", async () => {
  await addTask("One");
  const { folder } = await tried.session(developer1);
  await tried.repo.write("one.txt", "One\n", folder);
  await tried.report(developer1, "done");
  await tried.session(tester);
  await tried.report(tester, "done");
  await until(async () => (await tried.questions()).includes("task-1-approval"));
  await tried.repo.git(["merge", "--quiet", "--no-ff", "-m", "Task 1", "agents/task-1"]);
  await tried.repo.git(["worktree", "remove", folder]);
  await tried.repo.git(["branch", "-d", "agents/task-1"]);
  await tried.answer("task-1-approval", "approve");
  await tried.untilOutput(task(1), "column", "done");
});

test("one whose conversation was in a folder that is gone begins a new one", async () => {
  await addTask("One");
  await tried.session(developer1);
  await tried.report(developer1, "done");
  await tried.session(tester);
  await tried.report(tester, "done");
  await tried.answer("task-1-approval", "approve");
  await tried.untilOutput(task(1), "column", "done");
  await addTask("Two");
  const { folder } = await tried.session(developer1, 2);
  const answer = tried.harness.use(developer1, "ask", { colleague: "Tester", question: "How do you test it?" });
  expect((await tried.session(tester, 2)).folder).toBe(folder);
  tried.harness.says(tester, "By hand");
  expect((await answer).text).toContain("By hand");
});

test("an agent that no model answers waits for a person, who is told why", async () => {
  await addTask("One");
  await tried.session(developer1);
  tried.harness.set(developer1, { status: "free", problem: "No model answers. Is it running?" });
  await tried.untilOutput(task(1), "hold", "Developer 1 has stopped: No model answers. Is it running?");
  await until(async () => (await tried.questions()).includes("task-1-stopped"));
  expect((await tried.outputs("orchestrator/question-task-1-stopped")).text).toBe("Developer 1 has stopped: No model answers. Is it running? Shall “One” go on?");
  await tried.settle();
  expect(sent(developer1)).toEqual([]);
  await tried.answer("task-1-stopped", "go-on");
  await until(() => sent(developer1).length === 1);
  expect((await tried.outputs(task(1))).hold).toBeUndefined();
});

test("a new team does not change which commands its project allows", async () => {
  await tried.call(`${tried.project}:calls.save`, { name: "Practice", allowedCommands: ["bun test"], ownFolders: true });
  const [, definition] = (await tried.call("orchestrator/team-definitions:calls.makeUsual", { harness: "made-up", models: [] })) as [string, string];
  const other = (await tried.call("orchestrator/teams:calls.create", { name: "Team 2", definition, project: tried.project })) as string;
  const [member] = (await tried.outputs(other)).members as [{ id: string }];
  await until(() => tried.harness.keys().includes(member.id.split("/")[1]!));
  await tried.settle();
  expect((await tried.outputs(tried.project)).allowedCommands).toEqual(["bun test"]);
  await tried.call(`${other}:calls.addTask`, { title: "One", description: "It", ready: true });
  expect((await tried.session(member.id.split("/")[1]!)).allowedCommands).toEqual(["bun test"]);
});

test("each agent is told twice that it has not reported, also when the one before it was", async () => {
  await addTask("Several files");
  await tried.session(developer1);
  for (const count of [1, 2]) {
    tried.harness.set(developer1, { status: "free" });
    await until(() => sent(developer1).length === count);
  }
  await tried.report(developer1, "done");
  await tried.session(tester);
  tried.harness.set(tester, { status: "free" });
  await until(() => sent(tester).length === 1);
  expect(await tried.questions()).toEqual([]);
});

test("what has been begun goes before a new user request", async () => {
  await begin({ agentsAtOnce: 1 });
  await addTask("Several files");
  await tried.session(developer1);
  await request();
  await tried.report(developer1, "done");
  await tried.session(tester);
  await tried.settle();
  expect(sessionsOf(manager)).toBe(0);
});

test("only one task is begun in a shared folder, also when a person moves another one", async () => {
  await tried.call(`${tried.project}:calls.save`, { name: "Practice", allowedCommands: [], ownFolders: false });
  await addTask("First");
  await addTask("Second");
  await tried.session(developer1);
  await tried.call(`${task(2)}:calls.move`, { column: "in-development" });
  await tried.settle();
  expect(sessionsOf(developer2)).toBe(0);
});

test("the tokens of a colleague of a colleague belong to the task that it began with", async () => {
  await addTask("Several files");
  await tried.session(developer1);
  const first = tried.harness.use(developer1, "ask", { colleague: "Tester", question: "How do you test it?" });
  await tried.session(tester);
  const second = tried.harness.use(tester, "ask", { colleague: "Developer 2", question: "Do you know?" });
  await tried.session(developer2);
  tried.harness.set(developer2, { tokensUsed: 70 });
  tried.harness.says(developer2, "No");
  await tried.untilOutput(task(1), "tokensUsed", 70);
  expect(await second).toEqual({ text: "Developer 2 answers: No" });
  tried.harness.says(tester, "With bun test");
  expect(await first).toEqual({ text: "Tester answers: With bun test" });
});

/** Developer 1 has stopped with task 1, and developer 2 works on task 2, which is all that there is room for. */
async function fillAfterStop() {
  await begin({ agentsAtOnce: 1 });
  await addTask("One");
  await addTask("Two");
  await tried.session(developer1);
  await tried.report(developer1, "stuck", "What is a word?");
  await tried.session(developer2);
}

test("a task that a person lets go on waits for its turn, and goes before what has not been begun", async () => {
  await fillAfterStop();
  await addTask("Three");
  await tried.answer("task-1-stopped", "go-on", "It is between spaces");
  await tried.untilOutput(task(1), "resume", "It is between spaces");
  await tried.settle();
  expect(sent(developer1)).toEqual([]);
  expect(await tried.questions()).toEqual([]);
  await tried.report(developer2, "stuck", "I cannot either");
  await until(() => sent(developer1).length === 1);
  expect(sent(developer1)[0]).toMatchObject({ text: "It is between spaces" });
  await tried.settle();
  expect((await tried.outputs(task(1))).resume).toBeUndefined();
  expect((await tried.outputs(task(3))).member).toBeUndefined();
});

test("a task still waits for its turn after a restart of the orchestrator", async () => {
  await fillAfterStop();
  await tried.answer("task-1-stopped", "go-on", "It is between spaces");
  await tried.untilOutput(task(1), "resume", "It is between spaces");
  await tried.restart();
  await until(async () => (await tried.administrator.get(`${tried.team}:online`)) === true);
  await tried.settle();
  expect(sent(developer1)).toEqual([]);
  await tried.report(developer2, "stuck");
  await until(() => sent(developer1).length === 1);
});

test("a person cannot make an agent work above the limit by writing to it, but can write to one that works", async () => {
  await fillAfterStop();
  await expect(tried.call(`orchestrator/${developer1}:calls.send`, { text: "Go on" })).rejects.toThrow("1 agent works already");
  await expect(tried.call(`orchestrator/${tester}:calls.send`, { text: "What do you test?" })).rejects.toThrow("1 agent works already");
  await tried.call(`orchestrator/${developer2}:calls.send`, { text: "Be quick" });
  expect(sent(developer2)).toHaveLength(1);
  expect(await tried.questions()).toEqual(["task-1-stopped"]);
});

test("of two messages at the same moment, only one makes an agent work when there is room for one", async () => {
  await begin({ agentsAtOnce: 1 });
  const both = await Promise.allSettled([developer1, developer2].map((key) => tried.call(`orchestrator/${key}:calls.send`, { text: "What do you do?" })));
  expect(both.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
});

test("an agent and the colleague that it asks take one place together", async () => {
  await begin({ agentsAtOnce: 1 });
  await addTask("One");
  await addTask("Two");
  await tried.session(developer1);
  const answer = tried.harness.use(developer1, "ask", { colleague: "Tester", question: "How do you test it?" });
  await tried.session(tester);
  await tried.settle();
  expect(sessionsOf(developer2)).toBe(0);
  tried.harness.says(tester, "With bun test");
  expect((await answer).text).toContain("With bun test");
  await tried.settle();
  expect(sessionsOf(developer2)).toBe(0);
});

test("a colleague that waits for its turn gets that of whoever asks it, so that they do not wait for each other", async () => {
  await begin({ agentsAtOnce: 1 });
  await addTask("One");
  await tried.session(developer1);
  await tried.report(developer1, "done");
  await tried.session(tester);
  await tried.report(tester, "stuck", "I cannot test it");
  await addTask("Two");
  await until(() => sessionsOf(developer1) + sessionsOf(developer2) === 2);
  const asker = sessionsOf(developer2) === 1 ? developer2 : developer1;
  await tried.answer("task-1-stopped", "go-on", "Try again");
  await tried.untilOutput(task(1), "resume", "Try again");
  const answer = tried.harness.use(asker, "ask", { colleague: "Tester", question: "How do you test it?" });
  await until(() => sent(tester).length === 1);
  await tried.report(tester, "done");
  await until(() => sent(tester).length === 2);
  tried.harness.says(tester, "With bun test");
  expect((await answer).text).toContain("With bun test");
});

test("a team that is stopped takes no place, and its agents wait for their turn when it goes on", async () => {
  await begin({ agentsAtOnce: 1 });
  await addTask("One");
  await tried.session(developer1);
  await tried.call(`${tried.team}:calls.stop`);
  const definition = (await tried.outputs(tried.team)).definition as string;
  const other = (await tried.call("orchestrator/teams:calls.create", { name: "Team 2", definition, project: tried.project })) as string;
  const its = ((await tried.outputs(other)).members as { id: string }[]).map(({ id }) => id.split("/")[1]!);
  await tried.call(`${other}:calls.addTask`, { title: "Two", description: "It", ready: true });
  await tried.session(its[1]!);
  await tried.call(`${tried.team}:calls.goOn`);
  await tried.settle();
  expect(sent(developer1)).toEqual([]);
  await tried.report(its[1]!, "stuck");
  await until(() => sent(developer1).length === 1);
});

test("one button stops every team, and an agent without a team", async () => {
  await addTask("One");
  await tried.session(developer1);
  const { definition } = await tried.outputs(`orchestrator/${developer1}`);
  const alone = (await tried.call("orchestrator/members:calls.create", { name: "Alone", definition, folder: tried.repo.folder })) as string;
  const key = alone.split("/")[1]!;
  await tried.untilOutput(alone, "agent", `made-up/agent/${key}`);
  await tried.call(`${alone}:calls.send`, { text: "What is this?" });
  await tried.call("orchestrator/teams:calls.stopAll");
  await tried.untilOutput(tried.team, "paused", true);
  await until(() => [developer1, key].every((each) => tried.harness.given("interrupt").some((given) => given.key === each)));
});

test("how many requests an agent may make for one message is a setting", async () => {
  await addTask("One");
  expect(await tried.session(developer1)).toMatchObject({ mostRequests: 40 });
  await begin({ requestsPerMessage: 5 });
  await addTask("One");
  expect(await tried.session(developer1)).toMatchObject({ mostRequests: 5 });
});

const definition = "orchestrator/team-definition-1";
const saveDefinition = (plan: object) => tried.call(`${definition}:calls.save`, { name: "Team for software", plan });
const planOf = async (id: string) => (await tried.outputs(id)).plan;

test("a team keeps its plan when its definition is changed, and gets the new one when it has nothing left to do", async () => {
  const before = await planOf(tried.team);
  // Without the tester, and with a third developer that only gets work in the board.
  const [pending, ready, development, , approval, done] = before.columns;
  const developers = ["developer", "developer-2", "developer-3"];
  const plan = {
    places: [...before.places.filter(({ key }: { key: string }) => key !== "tester"), { key: "developer-3", definition: before.places[1].definition }],
    lines: [{ from: "person", to: "project-manager" }, ...developers.map((to) => ({ from: "project-manager", to }))],
    columns: [pending, ready, { ...development, places: developers }, approval, { ...done, key: "finished" }],
  };
  await saveDefinition(plan);
  expect(await planOf(tried.team)).toEqual(before);
  await addTask("Several files");
  await tried.session(developer1);
  await expect(tried.call(`${tried.team}:calls.update`)).rejects.toThrow("It still has work to do: Task 1");
  await tried.report(developer1, "done");
  await tried.session(tester);
  await tried.report(tester, "done");
  await tried.answer("task-1-approval", "approve");
  await tried.untilOutput(task(1), "column", "done");

  const members = (await tried.outputs(tried.team)).members as { id: string; place: string }[];
  await tried.call(`${tried.team}:calls.update`);
  const now = (await tried.outputs(tried.team)).members as { id: string; place: string }[];
  expect(await planOf(tried.team)).toEqual(plan);
  expect(now.slice(0, 3)).toEqual(members.slice(0, 3));
  expect(now[3]).toMatchObject({ place: "developer-3" });
  expect(await tried.administrator.get(`orchestrator/${tester}:online`).catch(() => false)).not.toBe(true);
  expect(((await tried.administrator.get(now[3]!.id)) as { name?: string }).name).toBe("Developer 3");
  expect(await tried.outputs(task(1))).toMatchObject({ column: "finished" });
  for (const title of ["One", "Two", "Three"]) await addTask(title);
  await tried.session(now[3]!.id.split("/")[1]!);
});
