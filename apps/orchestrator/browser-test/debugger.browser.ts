// @plugins orchestrator, simple-harness
import { afterAll, beforeAll, expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { waitForEntries, type Page } from "@f1/browser-test";
import { makeAgent, startTestAgents, type TestAgents } from "./agents.ts";

let app: TestAgents;
let page: Page;

beforeAll(async () => {
  app = await startTestAgents();
  const client = await app.connectAdministrator("office");
  await writeFile(`${app.folder}/notes.txt`, "The secret word is pineapple");
  app.model.answerWith(({ last }) => (last === "Look at the notes" ? { thoughts: "I had better look", uses: [{ tool: "read_file", given: { path: "notes.txt" } }] } : { says: "It is a fruit" }));
  const first = await makeAgent(client, { folder: app.folder });
  await makeAgent(client, { name: "Tester 1", folder: app.folder });
  page = await app.openAsAdministrator();
  await waitForEntries(page, 5);
  await page.goTo(`${app.address}/#/orchestrator/agents/${first}`);
  await page.waitFor("main .agent .status", "Free");
  await page.type("main .agent form textarea", "Look at the notes");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main .message.agent", "It is a fruit");
});
afterAll(() => app?.stop());

const count = (selector: string): Promise<number> => page.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);

test("each agent has a row with what it did, and the inspector shows all about an entry", async () => {
  await page.click("header button", "Debugger");
  await page.waitFor("main .names button", "Tester 1");
  await page.waitFor("main .entry.type-tool");
  expect(await count("main .entry.type-request")).toBe(2);
  // They are short beside five minutes, and lie on top of each other.
  await page.evaluate(`document.querySelector("main .entry.type-tool").click()`);
  await page.waitFor("main .inspector h2", "read_file");
  await page.waitFor("main .inspector pre", "pineapple");
  expect(await page.evaluate("location.hash")).toMatch(/^#\/orchestrator\/debugger\/\d+$/);
});

test("one can go from entry to entry, and a request has its instructions, thoughts and tokens", async () => {
  await page.click('main .inspector button[aria-label="The one before"]');
  await page.waitFor("main .inspector .name", "Request to a model");
  await page.waitFor("main .inspector pre", "You are Developer 1");
  await page.waitFor("main .inspector pre", "I had better look");
  await page.waitFor("main .inspector td", "made-up/model");
});

test("the types are filters, which are in the address", async () => {
  await page.click("main .filters button", "Requests to a model");
  await page.waitUntilGone("main .entry.type-request");
  expect(await page.evaluate("location.hash")).toContain(":show=message-tool-question");
  await page.reload();
  await page.waitFor("main .entry.type-tool");
  expect(await count("main .entry.type-request")).toBe(0);
  await page.click("main .filters button", "Requests to a model");
  await page.waitFor("main .entry.type-request");
});

test("the time line is zoomed and moved, and goes back to now", async () => {
  const widthOf = () => page.evaluate(`document.querySelector("main .lanes .ruler span")?.textContent`);
  const before = await widthOf();
  for (let time = 0; time < 3; time++) await page.click('main button[aria-label="Show a longer time"]');
  await page.waitUntil("other marks", `document.querySelector("main .lanes .ruler span")?.textContent !== ${JSON.stringify(before)}`);
  await page.click('main button[aria-label="Earlier"]');
  await page.click('main button[aria-label="Earlier"]');
  await page.waitUntilGone("main .now");
  await page.click("main .controls button", "Now");
  await page.waitFor("main .now");
  await page.waitFor("main .entry.type-tool");
});

test("an entry leads to its place in the conversation, and back", async () => {
  await page.evaluate(`document.querySelector("main .entry.type-tool").click()`);
  await page.waitFor("main .inspector h2", "read_file");
  await page.click("main .inspector .link", "Developer 1");
  await page.waitFor("main .list > .tool.selected");
  expect(await page.evaluate("location.hash")).toMatch(/agents\/member-1\/\d+$/);
  await page.click("main .message.person .time");
  await page.waitFor("main .inspector .message", "Look at the notes");
});
