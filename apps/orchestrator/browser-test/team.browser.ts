// @plugins orchestrator, simple-harness
import { afterAll, beforeAll, expect, test } from "bun:test";
import { waitForEntries, type Page } from "@f1/browser-test";
import { makePracticeRepo, type PracticeRepo } from "../plugins/orchestrator/test/practice-repo.ts";
import { startTestAgents, type TestAgents } from "./agents.ts";

let app: TestAgents;
let page: Page;
let repo: PracticeRepo;

beforeAll(async () => {
  [app, repo] = await Promise.all([startTestAgents(), makePracticeRepo()]);
  const administrator = await app.connectAdministrator("office");
  await administrator.call("orchestrator/projects:calls.create", { name: "Practice", folder: repo.folder });
  page = await app.openAsAdministrator();
  await waitForEntries(page, 5);
  await page.resize(1400, 900);
  // The agent writes a file, and reports when it has seen that it is written.
  app.model.answerWith(({ messages, last }) => {
    if (messages.at(-1)!.role !== "tool") return { uses: [{ tool: "write_file", given: { path: "hello.txt", content: last.includes("Danish") ? "Hej\n" : "Hello\n" } }] };
    return last.startsWith("Written") ? { uses: [{ tool: "report", given: { outcome: "done", result: "The file says hello" } }] } : { says: "Finished." };
  });
});
afterAll(async () => {
  await app?.stop();
  await repo?.remove();
});

test("a team is made on the page, with the usual definitions", async () => {
  await page.goTo(`${app.address}/#/orchestrator/teams`);
  await page.click("main button", "New team");
  await page.click("main form button", "Make the usual ones");
  await page.waitFor("main form select option", "Single developer");
  await page.choose("main form label:nth-of-type(2) select", "Single developer");
  await page.click("main form button", "Make the team");
  await page.waitFor("main h2 .name", "Single developer");
  expect(await page.evaluate("location.hash")).toBe("#/orchestrator/teams/team-1");
  for (const column of ["Pending", "Ready", "In development", "For approval", "Done"]) await page.waitFor("main .board h3", column);
});

test("what the person asks for is worked on, sent back, approved and merged", async () => {
  await page.type("main .ask textarea", "Say hello in a file");
  await page.click("main .ask button", "Ask the team");
  await page.waitFor("main .job h3", "Say hello in a file");
  await page.waitFor("main section[aria-label='For approval'] .task", "Waits for you");
  await page.click("main .task", "Say hello");
  expect(await page.evaluate("location.hash")).toBe("#/orchestrator/teams/team-1/task-1");
  await page.click("main .job button", "Show what it changes");
  await page.waitFor("main .job pre .added", "+Hello");
  await page.click("main .question button", "Send back");
  await page.type("main .question textarea", "Say it in Danish");
  await page.click("main .question button", "Send “Send back”");
  await page.waitFor("main .job .note.back", "Say it in Danish");
  await page.waitFor("main .question button", "Approve");
  await page.click("main .question button", "Approve");
  await page.waitFor("main section[aria-label='Done'] .task", "Say hello");
  await page.waitFor("main .request", "Finished");
  expect(await repo.read("hello.txt")).toBe("Hej\n");
});

test("a task is added, described and moved by the person, and the team is stopped", async () => {
  await page.click("main h2 button", "Stop all");
  await page.waitFor("main .notice", "stopped");
  await page.click("main .ask button", "Add a task");
  await page.type("main .add input", "Another");
  await page.click("main .add input[type='checkbox']");
  await page.click("main .add button", "Add the task");
  await page.waitFor("main section[aria-label='Pending'] .task", "Another");
  await page.click("main .job button", "It is ready to be worked on");
  await page.waitFor("main section[aria-label='Ready'] .task", "Nobody has it yet");
  await page.click("main h2 button", "Go on");
  await page.waitFor("main section[aria-label='For approval'] .task", "Another");
});
