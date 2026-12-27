import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "./usable.ts";

// An administrator adds an agent in Admin, and it connects with the line that is shown.

let home: TestHome;
let page: Page;

beforeAll(async () => {
  const free = Bun.serve({ port: 0, fetch: () => new Response() });
  const agentsPort = free.port!;
  await free.stop(true);
  home = await startTestHome({ agentsPort });
  page = await home.openAsAdministrator();
  await waitForEntries(page, 5);
  await page.click("nav a", "Admin");
});
afterAll(() => home?.stop());

const part = "[aria-label=Agents]";

/** Asks for the tools as the agent does, with what is in the line. */
function askForTools(line: string): Promise<Response> {
  const [, address] = /(http:\S+)/.exec(line)!;
  const [, authorization] = /"Authorization: ([^"]+)"/.exec(line)!;
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: authorization! };
  return fetch(address!, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) });
}

test("an agent is added and approved in one step, and connects with the line that is shown once", async () => {
  await page.waitUntil("the button can be used", `[...document.querySelectorAll("${part} button")].some((button) => button.textContent.includes("Add an agent") && !button.disabled)`);
  await page.click(`${part} button`, "Add an agent");
  await page.type("dialog input", "Claude");
  await page.click("dialog button", "Add");
  await page.waitFor("dialog h2", "Claude has been added");
  expect(await findUnreadable(page)).toEqual([]);
  await page.resize(390, 844);
  expect(await findTooSmall(page)).toEqual([]);
  await page.resize(1400, 950);
  const line: string = await page.evaluate(`document.querySelector("dialog textarea").value`);
  await page.waitFor("main", "Nobody is waiting");
  await page.waitFor("[aria-label=Clients] tbody tr", "agent-claude");
  await page.waitFor(`${part} li`, "Not used yet");

  const response = await askForTools(line);
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("find_objects");
  await page.click("dialog button", "Done");
  await page.waitUntilGone("dialog");
  await page.waitFor(`${part} li`, "Last used");

  await page.click("main [role=switch]", "agent-claude is enabled");
  await page.waitFor(`${part} li`, "Disabled");
  expect((await askForTools(line)).status).toBe(403);
});

test("a name that is taken is refused in the window", async () => {
  await page.click(`${part} button`, "Add an agent");
  await page.type("dialog input", "claude");
  await page.click("dialog button", "Add");
  await page.waitFor("dialog [role=alert]", "There is already an agent");
  await page.click("dialog button", "Cancel");
  await page.waitUntilGone("dialog");
});
