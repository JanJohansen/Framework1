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
  await page.waitFor(".objects", "Reading lamp");
  await page.click(".objects button", "Reading lamp");
  await page.waitFor(".object header", "Reading lamp");
});

afterAll(async () => {
  await home.stop();
});

const panel = ".object";
/** What the parts of the panel are, from the top: the header, then each section by its heading, and each collapsible part by its summary. */
const partsOfPanel = (): Promise<string[]> =>
  page.evaluate(`[...document.querySelectorAll("${panel} > :not(.back)")].map((part) => part.tagName === "DETAILS" ? "details:" + part.querySelector("summary").textContent.trim() : part.tagName === "HEADER" ? "header" : part.getAttribute("aria-label"))`);

test("the inputs come first, then the outputs, and everything else is below them", async () => {
  await page.waitFor('.object [aria-label="Inputs"] .name', "Brightness");
  const parts = await partsOfPanel();
  expect(parts.slice(0, 3)).toEqual(["header", "Inputs", "Outputs"]);
  expect(parts.slice(3).every((part) => part?.startsWith("details:"))).toBe(true);
  expect(parts).toContain("details:Details");
  expect(await page.evaluate(`document.querySelector("main .content .object") !== null`)).toBe(true);
});

test("the header has the name, whether it is online, what is known of it, and a small button to show it in Architecture, which is an icon", async () => {
  expect(await page.evaluate(`document.querySelector(".object header h2").textContent`)).toBe("Reading lamp");
  expect(await page.evaluate(`document.querySelector(".object header code").textContent`)).toBe("home-assistant/device/reading-lamp");
  expect(await page.evaluate(`document.querySelector(".object header .online").textContent`)).toBe("Online");
  const facts = await page.evaluate(`[...document.querySelectorAll(".object .facts > div")].map((fact) => fact.querySelector("dt").textContent + ": " + [...fact.querySelectorAll("dd > *")].map((value) => value.textContent).join(", "))`);
  expect(facts).toEqual(["Room: Living room", "Integration: test", "Type: home-assistant.device@1", "Owner: Home Assistant", "ID: home-assistant/device/reading-lamp"]);
  const button = await page.evaluate(`(() => { const found = document.querySelector('.object header button[aria-label="Show in Architecture"]'); return found && { text: found.textContent.trim(), title: found.title }; })()`);
  expect(button).toEqual({ text: "", title: "Show in Architecture" });
});

test("how values are sent is not shown in the panel", async () => {
  expect(await page.evaluate(`document.querySelector('.object [aria-label="How values are sent"]')`)).toBeNull();
  expect(await page.evaluate(`document.querySelector(".object").textContent.includes("always sent")`)).toBe(false);
});

test("the sections that are not needed to use the object are closed until they are opened", async () => {
  expect(await page.evaluate(`[...document.querySelectorAll(".object details")].some((part) => part.open)`)).toBe(false);
  await page.click(".object summary", "Details");
  await page.waitFor(".object details[open]", "Subscribers");
});

test("an input shows what it is now, and has its own control and button, once", async () => {
  const inputs = await page.evaluate(`[...document.querySelectorAll('.object [aria-label="Inputs"] > *, .object [aria-label="Inputs"] li')].length`);
  expect(inputs).toBeGreaterThan(0);
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Set inputs"], .object [aria-label="Inputs"] ul.ports').length`)).toBe(0);
  const onRow = await page.evaluate(`[...document.querySelectorAll('.object [aria-label="Inputs"] .input')].find((row) => row.querySelector(".name")?.textContent.trim() === "On")?.textContent.replace(/\\s+/g, " ").trim()`);
  expect(onRow).toContain("false");
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Inputs"] button[role="switch"][aria-label="On"]').length`)).toBe(1);
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Inputs"] input[type="range"][aria-label="Brightness"]').length`)).toBe(1);
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Inputs"] button[aria-label^="Set "]').length`)).toBe(0);
  await page.waitFor(`.object [aria-label="Inputs"] #input-light-reading_lamp-on`);
});

test("a call is shown once, in its own section, with its button", async () => {
  await page.click(".objects button", "Kettle");
  await page.waitFor(".object header", "Kettle");
  await page.waitFor('.object [aria-label="Calls"] button', "Run Boil");
  expect((await partsOfPanel()).slice(0, 3)).toEqual(["header", "Outputs", "Calls"]);
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Calls"]').length`)).toBe(1);
  expect(await page.evaluate(`document.querySelector('.object [aria-label="Calls"]').querySelector('button[aria-label="Run Boil"]') !== null`)).toBe(true);
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Run a call"], .object [aria-label="Calls"] ul.ports').length`)).toBe(0);
});
