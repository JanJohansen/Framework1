// @plugins orchestrator, simple-harness
import { afterAll, beforeAll, expect, test } from "bun:test";
import { waitForEntries, type Page } from "@f1/browser-test";
import { makePracticeRepo, type PracticeRepo } from "../plugins/orchestrator/test/practice-repo.ts";
import { startTestAgents, type TestAgents } from "./agents.ts";

/* The whole team for software in the graph, with the time line and the overview. */

let app: TestAgents;
let page: Page;
let repo: PracticeRepo;
let administrator: Awaited<ReturnType<TestAgents["connectAdministrator"]>>;

beforeAll(async () => {
  [app, repo] = await Promise.all([startTestAgents(), makePracticeRepo()]);
  administrator = await app.connectAdministrator("office");
  const project = await administrator.call("orchestrator/projects:calls.create", { name: "Practice", folder: repo.folder });
  const [definition] = (await administrator.call("orchestrator/team-definitions:calls.makeUsual", { harness: "simple-harness", models: [] })) as string[];
  await administrator.call("orchestrator/teams:calls.create", { name: "Our team", definition, project });
  // The project manager makes one task, and the developer asks something before it is finished.
  app.model.answerWith(({ messages, last }) => {
    const isFirst = messages.at(-1)!.role !== "tool";
    const report = { uses: [{ tool: "report", given: { outcome: "done", result: "It is as it should be" } }] };
    if (String(messages[0]!.content).startsWith("You are Project manager")) return isFirst ? { uses: [{ tool: "give_task", given: { title: "Say hello", description: "In a file" } }] } : last.startsWith("Task 1") ? report : { says: "Finished." };
    if (String(messages[0]!.content).startsWith("You are Developer") && isFirst) return { uses: [{ tool: "ask_person", given: { question: "In which language?" } }] };
    return last.includes("has been handed over") ? { says: "Finished." } : report;
  });
  page = await app.openAsAdministrator();
  await waitForEntries(page, 5);
  await page.resize(1500, 950);
});
afterAll(async () => {
  await app?.stop();
  await repo?.remove();
});

test("the graph has the person and every agent, with what they do", async () => {
  await page.goTo(`${app.address}/#/orchestrator/teams/team-1`);
  await page.click("main .switch button", "Graph");
  expect(await page.evaluate("location.hash")).toBe("#/orchestrator/teams/team-1:graph");
  for (const name of ["You", "Project manager", "Developer 1", "Developer 2", "Tester"]) await page.waitFor("main .node", name);
  await page.waitFor("main .node", "Free");
  expect(await page.evaluate("document.querySelectorAll('main .graph line').length")).toBe(5);
  await page.type("main .ask textarea", "Say hello");
  await page.click("main .ask button", "Ask the team");
  await page.waitFor("main .node.waiting", "Task 1 Say hello");
  await page.waitFor("main .node.waiting", "1 thing waits");
});

test("what is selected in one is selected in all, and is in the address", async () => {
  // The task marks the agent that has it, in the graph and in the time line.
  await page.goTo(`${app.address}/#/orchestrator/teams/team-1/task-1:graph`);
  await page.waitFor("main .job h3", "Say hello");
  await page.waitFor("main .node.selected", "Developer 1");
  await page.waitFor("main .names .selected", "Developer 1");
  await page.click("main .names button", "Project manager");
  await page.waitFor("main .agent .name", "Project manager");
  await page.waitFor("main .node.selected", "Project manager");
  // The entries of a short time lie on top of each other, so it is selected with the keyboard.
  await page.waitFor("main .lane.selected .entry[aria-label^='Tools']");
  await page.evaluate("document.querySelector(\"main .lane.selected .entry[aria-label^='Tools']\").focus()");
  await page.press("Enter");
  await page.waitFor("main .agent .list .selected");
  expect(await page.evaluate("location.hash")).toMatch(/^#\/orchestrator\/teams\/team-1\/member-1\/\d+:graph$/);
  // The agent marks its task on the board.
  await page.click("main .node", "Developer 1");
  await page.click("main .switch button", "Board");
  await page.waitFor("main .task.selected", "Say hello");
});

test("each number of the overview leads to what it counts", async () => {
  await page.click("header button", "Overview");
  await page.waitFor("main .number", "4agents, 1 working");
  await page.waitFor("main .number.waiting", "1waits for you");
  await page.waitFor("main .entry", "Project manager");
  await page.click("main .questions button", "Developer 1 asks");
  await page.waitFor("main .job h3", "Say hello");
  await page.click("header button", "Overview");
  await page.click("main .number", "1active task");
  await page.waitFor("main .board .task", "Say hello");
  await page.waitFor("footer", "Simple harness: 4 agents");
});

test("the person is asked in the graph, and the task goes on to the tester", async () => {
  await page.click("main .switch button", "Graph");
  await page.click("main .node", "You");
  await page.click("main .right .question button", "Answer");
  await page.type("main .right .question textarea", "In English");
  await page.click("main .right .question button", "Send “Answer”");
  await page.waitFor("main .right .question", "is finished. Approve it");
  await page.click("main .right .question button", "Approve");
  await page.waitFor("main .right .questions", "Nothing waits for you");
  await page.waitFor("main .node", "Nothing waits");
});

test("one button in the overview stops all teams, and says which one is stopped", async () => {
  await page.click("header button", "Overview");
  // The card itself is a link to the agents, and the button beside it does not follow it.
  await page.click("main .agents .number", "working");
  await page.waitFor("main .card-heading", "New agent");
  await page.click("header button", "Overview");
  await page.click("main .agents button", "Stop all teams");
  await page.waitFor("main .agents", "Our team is stopped");
  await page.waitFor("main .agents button:disabled", "Stop all teams");
  await page.click("main .agents [role='status'] .link", "Open it");
  await page.waitFor("main .notice", "The team is stopped");
  await page.click("main h2 button", "Go on");
  await page.waitFor("main h2 button", "Stop all");
});

test("a task that a person lets go on says that it waits for its turn", async () => {
  await administrator.patch("orchestrator/settings", { config: { agentsAtOnce: 1 } });
  let finish = () => {};
  const isFinished = new Promise<void>((resolve) => (finish = resolve));
  app.model.answerWith(async ({ messages, last }) => {
    if (last.startsWith("A person has been told")) return { says: "Finished." };
    if (JSON.stringify(messages).includes("Task 2:")) return { uses: [{ tool: "report", given: { outcome: "stuck", result: "What is a word?" } }] };
    await isFinished;
    return { says: "Finished." };
  });
  const add = (title: string) => administrator.call("orchestrator/team-1:calls.addTask", { title, description: "It", ready: true });
  await add("Count words");
  await page.goTo(`${app.address}/#/orchestrator/teams/team-1/task-2`);
  await page.waitFor("main .job .question button", "Go on");
  await add("Count lines");
  await page.waitFor("main section[aria-label='In development'] .task", "3 Count lines");
  await page.click("main .job .question button", "Go on");
  await page.click("main .job .question button", "Send “Go on”");
  await page.waitFor("main .job [role='status']", "It waits for its turn");
  await page.waitFor("main .task.selected", "waits for its turn");
  finish();
});
