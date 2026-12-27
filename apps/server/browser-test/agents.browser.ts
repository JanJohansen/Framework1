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

/** Sends a message as the agent does, with what is in the example. */
function send({ url, headers }: Shown, method: string, params: object = {}): Promise<Response> {
  return fetch(url, { method: "POST", headers: { ...headers, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
}
const askForTools = (shown: Shown) => send(shown, "tools/list");
/** The answer of a tool, which also is what it says when it fails. */
async function use(name: string, given: object): Promise<string> {
  const text = await (await send(agent, "tools/call", { name, arguments: given })).text();
  return JSON.parse(text.slice(text.indexOf("{"))).result.content[0].text;
}
/** What the first test has found out about the agent that it adds. */
let agent: Shown;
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
  agent = shown;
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
});

const heading = (text: string) => ({ type: "heading", text, x: 0, y: 0, width: 32, height: 4 });

test("an agent makes a dashboard, which is seen at once, and its change of one can be taken back", async () => {
  expect(await use("save_dashboard", { name: "Kitchen", screen: "tablet", cards: [heading("From the agent")] })).toContain("/#/dashboard/board-1");
  await page.waitFor(`${part} summary`, "Has changed one thing");
  await page.click(`${part} summary`, "Has changed one thing");
  await page.click(`${part} a`, "Kitchen");
  await page.waitFor("[data-card]", "From the agent");
  await page.click(".toolbar button", "Edit");
  await page.click("[data-card]");
  await page.type(".right input", "From the user");
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  expect(await use("save_dashboard", { id: "dashboard/board-1", basedOn: 1, cards: [heading("Too late")] })).toContain("now version 2");

  await use("save_dashboard", { id: "dashboard/board-1", basedOn: 2, cards: [heading("Another idea")] });
  await page.waitFor("[data-card]", "Another idea");
  await page.waitFor(".by-agent", "An agent changed this dashboard");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click(".by-agent button", "Bring back the one before");
  await page.waitFor("[data-card]", "From the user");
  await page.waitUntilGone(".by-agent");
});

test("an agent draws a flow with a script type of its own, and it runs when the user has looked at it and deployed it", async () => {
  const code = "function setup() {\n  calls.press.onCall(() => {\n    outputs.times.value = (outputs.times.value ?? 0) + 1;\n    log(\"Pressed\");\n  });\n}";
  expect(await use("save_script_type", { name: "Counter", calls: [{ name: "press", valueType: "none" }], outputs: [{ name: "times", valueType: "number@1" }], code })).toContain("flow.script.counter@1");
  const nodes = [{ id: "button", type: "flow.button@1", name: "Press" }, { id: "count", type: "flow.script.counter@1", name: "How often" }];
  expect(await use("save_flow_draft", { name: "Counting", nodes, links: ["button.outputs.pressed > count.calls.press"] })).toContain("/#/flow/counting");
  await page.click("nav a", "Admin");
  await page.waitFor(`${part} summary`, "Has changed");
  await page.click(`${part} summary`, "Has changed");
  await page.click(`${part} a`, "Counting");
  await page.waitFor("[data-node]", "How often");
  const [first, second]: { left: number; right: number }[] = await page.evaluate(`[...document.querySelectorAll("[data-node]")].map((node) => { const { left, right } = node.getBoundingClientRect(); return { left, right }; })`);
  expect(first!.right).toBeLessThan(second!.left);

  expect(await use("read_flow", { id: "flow/counting" })).toContain("never been deployed");
  await page.click(".toolbar button", "Deploy");
  await page.waitUntilGone(".toolbar", "Not deployed");
  await page.click("[data-node] button", "Press");
  await page.waitUntil("the script to have counted", `/times\\s+1/.test(document.querySelector("[data-node=count]").innerText)`);
  expect(await use("read_flow", { id: "flow/counting" })).toMatch(/It runs[^]*How often: Pressed/);
});

test("the user reads and changes the notes that an agent has written about a script type", async () => {
  const id = "flow/script-types/counter";
  const notes = `.details textarea[aria-label="Notes"]`;
  await use("save_script_type", { id, basedOn: 1, notes: "Counts how often it is pressed." });
  await page.click("[data-node=count] .head");
  await page.waitUntil("the notes", `document.querySelector('${notes}')?.value === "Counts how often it is pressed."`);
  await page.type(notes, "Counts.\nIt begins at 0.");
  await page.waitUntil("the notes to have changed", `document.querySelector('${notes}').value.includes("begins")`);
  const saved = Date.now() + 5000;
  while (!(await use("read_script_type", { id })).includes("It begins at 0.")) {
    if (Date.now() > saved) throw new Error("The notes were not saved");
    await Bun.sleep(100);
  }
  expect(await use("read_script_type", { id })).toContain("version 1");
  expect(await findUnreadable(page)).toEqual([]);
});

test("an agent that may run deploys a change, and the user brings back what ran before", async () => {
  await page.click("nav a", "Admin");
  await page.choose(`[aria-label="What Claude can do"]`, "Run");
  const latest = Date.now() + 5000;
  while (!(await (await askForTools(agent)).text()).includes('"name":"deploy_flow"')) if (Date.now() > latest) throw new Error("The agent did not get the tool");
  const id = "flow/counting";
  const version = Number(/version (\d+)/.exec(await use("read_flow", { id }))![1]);
  await use("save_flow_draft", { id, basedOn: version, nodes: [{ id: "button" }, { id: "count" }, { id: "extra", type: "flow.button@1", name: "Extra" }], links: ["button.outputs.pressed > count.calls.press"] });
  expect(await use("deploy_flow", { id, basedOn: version + 1 })).toContain("It runs");
  await page.waitFor(`${part} summary`, "Last did something in the home");
  await page.click(`${part} summary`, "Last did something in the home");
  await page.waitFor(`${part} [aria-label="What Claude has done"] li`, "Deployed");
  await page.click(`${part} [aria-label="What Claude has done"] a`, "Counting");
  await page.waitFor(".by-agent", "An agent deployed this flow");
  await page.waitFor("[data-node]", "Extra");
  expect(await findUnreadable(page)).toEqual([]);
  // Something that goes wrong is taken back from a phone too.
  await page.resize(390, 800);
  await page.waitUntilGone(".toolbar button", "Deploy");
  await page.click(".by-agent button", "Bring back the one before");
  await page.waitUntilGone(".by-agent");
  await page.waitUntilGone("[data-node]", "Extra");
  await page.resize(1440, 860);
  await page.waitFor(".toolbar .status", "Deployed");
});

test("an administrator lets an agent only look, and disables it", async () => {
  await page.click("nav a", "Admin");
  await page.choose(`[aria-label="What Claude can do"]`, "Look");
  await page.waitUntil("the choice to be saved", `document.querySelector('[aria-label="What Claude can do"]').textContent.includes("Look")`);
  await Bun.sleep(200);
  expect(await (await askForTools(agent)).text()).not.toContain('"name":"save_dashboard"');
  await page.click("main [role=switch]", "agent-claude is enabled");
  await page.waitFor(`${part} li`, "Disabled");
  expect((await askForTools(agent)).status).toBe(403);
});

test("how a program is connected can be seen again, without the key", async () => {
  await page.click(`${part} summary`, "How to connect a program");
  await choose(`${part} details`, "antigravity");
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
