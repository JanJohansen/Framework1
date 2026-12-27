import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "./usable.ts";

// An administrator adds an agent in Admin, and it connects with the address and the key that are shown.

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

interface Shown {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
}

/** Asks for the tools as the agent does, with what is in the example. */
function askForTools({ url, headers }: Shown): Promise<Response> {
  return fetch(url, { method: "POST", headers: { ...headers, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) });
}
const textIn = (label: string): Promise<string> => page.evaluate(`document.querySelector("dialog textarea[aria-label='${label}']").value`);
const choose = (scope: string, program: string) => page.evaluate(`(() => { const select = document.querySelector("${scope} select"); select.value = "${program}"; select.dispatchEvent(new Event("change", { bubbles: true })); })()`);

test("an agent is added and approved in one step, and connects with the key that is shown once", async () => {
  await page.waitUntil("the button can be used", `[...document.querySelectorAll("${part} button")].some((button) => button.textContent.includes("Add an agent") && !button.disabled)`);
  await page.click(`${part} button`, "Add an agent");
  await page.type("dialog input", "Claude");
  await page.click("dialog button", "Add");
  await page.waitFor("dialog h2", "Claude has been added");
  expect(await findUnreadable(page)).toEqual([]);
  await page.resize(390, 844);
  expect(await findTooSmall(page)).toEqual([]);
  await page.resize(1400, 950);
  const [address, key] = [await textIn("Address"), await textIn("Key")];
  expect(key).toStartWith("f1_");
  await page.click("dialog button", "Copy");
  await page.waitFor("dialog button", "Copied");
  const shown: Shown = JSON.parse(await textIn("What to paste")).mcpServers.f1;
  expect(shown).toMatchObject({ url: address, headers: { Authorization: `Bearer ${key}` } });
  await choose("dialog", "copilot");
  await page.waitFor("dialog li", "MCP: Open User Configuration");
  expect(JSON.parse(await textIn("What to paste")).servers.f1).toEqual(shown);
  await page.waitFor("main", "Nobody is waiting");
  await page.waitFor("[aria-label=Clients] tbody tr", "agent-claude");
  await page.waitFor(`${part} li`, "Not used yet");

  const response = await askForTools(shown);
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("find_objects");
  await page.click("dialog button", "Done");
  await page.waitUntilGone("dialog");
  await page.waitFor(`${part} li`, "Last used");

  await page.click("main [role=switch]", "agent-claude is enabled");
  await page.waitFor(`${part} li`, "Disabled");
  expect((await askForTools(shown)).status).toBe(403);
});

test("how a program is connected can be seen again, without the key", async () => {
  await page.click(`${part} summary`, "How to connect a program");
  await choose(part, "antigravity");
  await page.waitFor(`${part} li`, "View raw config");
  const text: string = await page.evaluate(`document.querySelector("${part} details textarea").value`);
  expect(text).toContain("serverUrl");
  expect(text).toContain("THE KEY OF THE AGENT");
  expect(text).not.toContain("f1_");
  expect(await findUnreadable(page)).toEqual([]);
});

test("a name that is taken is refused in the window", async () => {
  await page.click(`${part} button`, "Add an agent");
  await page.type("dialog input", "claude");
  await page.click("dialog button", "Add");
  await page.waitFor("dialog [role=alert]", "There is already an agent");
  await page.click("dialog button", "Cancel");
  await page.waitUntilGone("dialog");
});
