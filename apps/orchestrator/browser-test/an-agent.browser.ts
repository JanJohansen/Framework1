// @plugins orchestrator, simple-harness
import { afterAll, beforeAll, expect, test } from "bun:test";
import { waitForEntries, type Page } from "@f1/browser-test";
import type { Client } from "@f1/sdk";
import { makeAgent, startTestAgents, untilReady, type TestAgents } from "./agents.ts";

let app: TestAgents;
let page: Page;
let client: Client;

beforeAll(async () => {
  app = await startTestAgents();
  client = await app.connectAdministrator("office");
  page = await app.openAsAdministrator();
  await waitForEntries(page, 5);
});
afterAll(() => app?.stop());

test("a definition and an agent are made on the page, and the agent answers", async () => {
  app.model.answerWith(({ last }) => ({ says: `I heard: ${last}` }));
  await page.goTo(`${app.address}/#/orchestrator/configuration/new`);
  await page.type('input[placeholder="Developer"]', "Developer");
  await page.type('textarea[rows="8"]', "Test what you change.");
  await page.click("main button", "Create definition");
  await page.waitFor("main .entry.selected", "Developer");
  expect(await page.evaluate("location.hash")).toBe("#/orchestrator/configuration/definition-1");

  await page.click("header button", "Agents");
  await page.click("main button", "New agent");
  await page.choose("main form select", "Developer");
  await page.type('input[placeholder="Developer 1"]', "Developer 1");
  await page.type('input[placeholder^="An empty folder"]', app.folder);
  await page.click("main button", "Create agent");
  await page.waitFor("main .agent .status", "Free");
  expect(await page.evaluate("location.hash")).toBe("#/orchestrator/agents/member-1");

  await page.type("main .agent form textarea", "Hello there");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .message.person", "Hello there");
  await page.waitFor("main .message.agent", "I heard: Hello there");
  await page.waitFor("main .agent .status", "Free");
});

test("the conversation is there after F1 has been started again, and the address leads to it", async () => {
  await app.restart();
  await page.reload();
  await page.waitFor("main .message.agent", "I heard: Hello there");
  await page.waitFor("main .agent .status", "Free");
  await page.type("main .agent form textarea", "Again");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .new-session");
  await page.waitFor("main .message.agent", "I heard: Again");
});

test("a question shows the whole command, and an answer lets the agent go on", async () => {
  await untilReady(client);
  const key = await makeAgent(client, { name: "Tester 1", folder: app.folder });
  const command = "Write-Output done";
  app.model.answerWith(({ last }) => (last === "Run it" ? { uses: [{ tool: "run_command", given: { command } }] } : { says: `It said: ${last}` }));
  await page.goTo(`${app.address}/#/orchestrator/agents/${key}`);
  await page.waitFor("main .agent .status", "Free");
  await page.type("main .agent form textarea", "Run it");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .question pre", command);
  await page.waitFor("main .agent .status", "Waiting for you");

  // It is also in the overview.
  await page.click("header button", "Overview");
  await page.waitFor("main .question pre", command);
  await page.click("main .questions > div > button", "Tester 1");
  await page.click("main .question button", "No");
  await page.type("main .question textarea", "Not now");
  await page.click("main .question button", "Send “No”");
  await page.waitFor("main .answered", "Answer: No, “Not now”");
  await page.waitFor("main .message.agent", "Not now");
  await page.waitFor("main .agent .status", "Free");
});

test("the mode and the allowed commands are changed on the page", async () => {
  await page.click("main .settings summary");
  await page.choose("main .settings select", "Plan");
  await page.waitFor("main .settings summary", "Plan, 0 commands");
  await page.type("main .settings textarea", "bun test");
  await page.click("main .settings button", "Save the commands");
  await page.waitFor("main .settings summary", "1 command without asking");
});

test("an agent that works can be interrupted", async () => {
  const never = Promise.withResolvers<{ says: string }>();
  app.model.answerWith(() => never.promise);
  await page.type("main .agent form textarea", "Take your time");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .agent .status", "Working");
  await page.click("main .agent form button", "Interrupt");
  await page.waitFor("main .agent .status", "Free");
  never.resolve({ says: "" });
});

test("why an agent has stopped by itself is seen above its conversation, until it works again", async () => {
  app.model.answerWith(() => ({ refusal: 500, says: "There is no room on the graphics card" }));
  await page.type("main .agent form textarea", "Are you there?");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .agent > [role=alert]", "There is no room on the graphics card");
  app.model.answerWith(() => ({ says: "Here I am" }));
  await page.type("main .agent form textarea", "And now?");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .message.agent", "Here I am");
  await page.waitUntilGone("main .agent > [role=alert]");
});

test("while the model has not answered yet, it is seen that it is waited for", async () => {
  const never = Promise.withResolvers<{ says: string }>();
  app.model.answerWith(() => never.promise);
  await page.type("main .agent form textarea", "Think about it");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .agent [role=status]", "Waiting for the model");
  never.resolve({ says: "Finished" });
  await page.waitFor("main .message.agent", "Finished");
});
