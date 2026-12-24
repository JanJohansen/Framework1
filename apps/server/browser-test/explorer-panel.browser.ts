import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

// The panel of the selected object puts what can be used first: its inputs, with what each one is now and the control that sets it, then its
// outputs. The rest is closed until it is opened, so that the panel is not crowded. Show in Architecture is a small button in the header.
let home: TestHome;
let page: Page;
let owner: Client;

beforeAll(async () => {
  home = await startTestHome();
  owner = await home.connectAdministrator();
  owner.announce("kettle", { type: ["kettle@1"], name: "Kettle", outputs: { temperature: { value: 20 } }, onCall: { boil: () => "boiling" } });
  await owner.patch("test-administrator/kettle", { definition: { calls: { boil: { result: "string@1" } } } });
  page = await home.openAsAdministrator();
  await waitForEntries(page, 2);
  await page.click("nav a", "Explorer");
  await page.waitFor("main tbody", "Reading lamp");
  await page.click("main tbody button", "Reading lamp");
  await page.waitFor("aside.right header", "Reading lamp");
});

afterAll(async () => {
  await home.stop();
});

const panel = "aside.right article";
/** What the parts of the panel are, from the top: the header, then each section by its heading, and each collapsible part by its summary. */
const partsOfPanel = (): Promise<string[]> =>
  page.evaluate(`[...document.querySelectorAll("${panel} > *")].map((part) => part.tagName === "DETAILS" ? "details:" + part.querySelector("summary").textContent.trim() : part.tagName === "HEADER" ? "header" : part.getAttribute("aria-label"))`);

test("the inputs come first, then the outputs, and everything else is below them", async () => {
  await page.waitFor('aside.right [aria-label="Inputs"] .name', "light-reading_lamp-brightness");
  const parts = await partsOfPanel();
  expect(parts.slice(0, 3)).toEqual(["header", "Inputs", "Outputs"]);
  expect(parts.slice(3).every((part) => part?.startsWith("details:"))).toBe(true);
  expect(parts).toContain("details:Details");
});

test("the header has the name, the ID and a small button to show the object in Architecture, which is an icon", async () => {
  expect(await page.evaluate(`document.querySelector("aside.right header h2").textContent`)).toBe("Reading lamp");
  expect(await page.evaluate(`document.querySelector("aside.right header code").textContent`)).toBe("home-assistant/device/reading-lamp");
  const button = await page.evaluate(`(() => { const found = document.querySelector('aside.right header button[aria-label="Show in Architecture"]'); return found && { text: found.textContent.trim(), title: found.title }; })()`);
  expect(button).toEqual({ text: "", title: "Show in Architecture" });
});

test("how values are sent is not shown in the panel", async () => {
  expect(await page.evaluate(`document.querySelector('aside.right [aria-label="How values are sent"]')`)).toBeNull();
  expect(await page.evaluate(`document.querySelector("aside.right").textContent.includes("always sent")`)).toBe(false);
});

test("the sections that are not needed to use the object are closed until they are opened", async () => {
  expect(await page.evaluate(`[...document.querySelectorAll("aside.right details")].some((part) => part.open)`)).toBe(false);
  await page.click("aside.right summary", "Details");
  await page.waitFor("aside.right details[open]", "Types");
  expect(await page.evaluate(`document.querySelector("aside.right details[open]").textContent`)).toContain("home-assistant.device@1");
});

test("an input shows what it is now, and has its own control and button, once", async () => {
  const inputs = await page.evaluate(`[...document.querySelectorAll('aside.right [aria-label="Inputs"] > *, aside.right [aria-label="Inputs"] li')].length`);
  expect(inputs).toBeGreaterThan(0);
  expect(await page.evaluate(`document.querySelectorAll('aside.right [aria-label="Set inputs"], aside.right [aria-label="Inputs"] ul.ports').length`)).toBe(0);
  const onRow = await page.evaluate(`[...document.querySelectorAll('aside.right [aria-label="Inputs"] .input')].find((row) => row.querySelector("label")?.textContent.trim() === "light-reading_lamp-on")?.textContent.replace(/\\s+/g, " ").trim()`);
  expect(onRow).toContain("nothing asked yet");
  expect(await page.evaluate(`document.querySelectorAll('aside.right [aria-label="Inputs"] button[role="switch"][aria-label="light-reading_lamp-on"]').length`)).toBe(1);
  expect(await page.evaluate(`document.querySelectorAll('aside.right [aria-label="Inputs"] input[type="range"][aria-label="light-reading_lamp-brightness"]').length`)).toBe(1);
  expect(await page.evaluate(`document.querySelectorAll('aside.right [aria-label="Inputs"] button[aria-label^="Set "]').length`)).toBe(0);
  await page.waitFor(`aside.right [aria-label="Inputs"] #input-light-reading_lamp-on`);
});

test("a call is shown once, in its own section, with its button", async () => {
  await page.click("main tbody button", "Kettle");
  await page.waitFor("aside.right header", "Kettle");
  await page.waitFor('aside.right [aria-label="Calls"]', "Run boil");
  expect((await partsOfPanel()).slice(0, 3)).toEqual(["header", "Outputs", "Calls"]);
  expect(await page.evaluate(`document.querySelectorAll('aside.right [aria-label="Calls"]').length`)).toBe(1);
  expect(await page.evaluate(`document.querySelector('aside.right [aria-label="Calls"]').textContent.includes("Run boil")`)).toBe(true);
  expect(await page.evaluate(`document.querySelectorAll('aside.right [aria-label="Run a call"], aside.right [aria-label="Calls"] ul.ports').length`)).toBe(0);
});
