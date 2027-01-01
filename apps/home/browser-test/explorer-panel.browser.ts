// @plugins explorer, history, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { openTab, startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findStickingOut, findTooSmall } from "@f1/browser-test";

// The selected object has tabs. The first has its ports in one table: what goes in is on the left, and what comes out on the right. Show in
// Architecture is a small button in the header.
let home: TestHome;
let page: Page;
let owner: Client;

beforeAll(async () => {
  home = await startTestHome();
  owner = await home.connectAdministrator();
  owner.announce("kettle", { type: ["kettle@1"], name: "Kettle", outputs: { temperature: { value: 20 } }, onCall: { boil: () => "boiling" } });
  await owner.patch("test-administrator/kettle", { definition: { calls: { boil: { result: "string@1" } } } });
  const greeting = { portType: "state", valueType: "string@1", name: "Greeting" };
  owner.announce("sign", { type: ["sign@1"], name: "Door sign", definition: { inputs: { greeting } }, onInput: { greeting: () => {} } } as never);
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Reading lamp");
  await page.click(".objects button", "Reading lamp");
  await page.waitFor(".object header", "Reading lamp");
});

afterAll(async () => {
  await home.stop();
});

const speed = { portType: "state", valueType: { type: "number@1", min: 0, max: 100, unit: "%" }, name: "Speed" };
/** What each row of the table has, from the top: its name, and what is in the columns for inputs and outputs. */
const rows = (): Promise<{ name: string; in: string | undefined; out: string | undefined }[]> =>
  page.evaluate(`[...document.querySelectorAll(".object .port")].map((row) => { const labelled = row.querySelector(".in [aria-label]"); return { name: row.querySelector(".name").textContent, in: labelled?.ariaLabel, out: row.querySelector(".out")?.textContent.trim() }; })`);

test("the ports are in a card for what is controlled and one for what is read, with headings, and an input and an output with the same name share a row", async () => {
  await page.resize(1440, 900);
  await page.waitFor(".object .port .name", "Brightness");
  expect(await page.evaluate(`[...document.querySelectorAll(".object [role=columnheader]")].filter((heading) => heading.checkVisibility()).map((heading) => heading.textContent)`)).toEqual(["Control", "Input", "Output", "Last day", "Measured", "Connection", "Output", "Last day", "Measured"]);
  expect(await rows()).toEqual([{ name: "On", in: "On", out: "false" }, { name: "Brightness", in: "Brightness", out: "0%" }, { name: "Available", out: "true" }, { name: "Error", out: "empty" }] as never);
  expect(await page.evaluate(`[...document.querySelectorAll(".object [role=tab]")].map((tab) => tab.textContent)`)).toEqual(["Control", "Links", "About"]);
  expect(await page.evaluate(`document.querySelector("main .content .object") !== null`)).toBe(true);
});

test("each value and control is under its heading, in each card", async () => {
  const lefts = (card: string, selector: string): Promise<number[]> => page.evaluate(`[...new Set([...document.querySelectorAll('.object .table[aria-label="${card}"] ' + ${JSON.stringify(selector)})].map((cell) => Math.round(cell.getBoundingClientRect().left)))]`);
  for (const [heading, cell] of [[2, ".in"], [3, ".out"], [5, ".time"]] as const) expect(await lefts("Control", `.port ${cell}`)).toEqual(await lefts("Control", `[role=columnheader]:nth-child(${heading})`));
  // Nothing goes in there, so what comes out has that place.
  expect(await lefts("Connection", ".port .out")).toEqual(await lefts("Connection", "[role=columnheader]:nth-child(3)"));
  expect(await lefts("Connection", ".port .out")).toEqual(await lefts("Control", ".port .in"));
});

test("the header has the name, whether it is online, what it is, and a small button to show it in Architecture, which is an icon", async () => {
  expect(await page.evaluate(`document.querySelector(".object header h2").textContent`)).toBe("Reading lamp");
  expect(await page.evaluate(`document.querySelector(".object header .dot").ariaLabel`)).toBe("Online");
  expect(await page.evaluate(`document.querySelector(".object header p").textContent`)).toBe("light@1 +3 · Living room · Online");
  const button = await page.evaluate(`(() => { const found = document.querySelector('.object header button[aria-label="Show in Architecture"]'); return found && { text: found.textContent.trim(), title: found.title }; })()`);
  expect(button).toEqual({ text: "", title: "Show in Architecture" });
});

test("what is known of the object is in the tab About, which stays open for the next object", async () => {
  await openTab(page, "About");
  await page.waitFor(".object .facts");
  const facts = await page.evaluate(`[...document.querySelectorAll(".object .facts > div")].map((fact) => fact.querySelector("dt").textContent + ": " + [...fact.querySelectorAll("dd > *")].map((value) => value.textContent).join(", "))`);
  expect(facts).toEqual(["Room: Living room", "Type: light@1, switchable@1, dimmable-light@1, device@1", "Owner: Home Assistant", "ID: home-assistant/device/reading-lamp"]);
  await page.click(".objects button", "Kettle");
  await page.waitFor(".object code", "test-administrator/kettle");
  await openTab(page, "Control");
  await page.click(".objects button", "Reading lamp");
  await page.waitFor(".object .port .name", "Brightness");
});

test("the arrow keys go from tab to tab", async () => {
  await page.evaluate(`document.querySelector(".object [aria-selected=true]").focus()`);
  await page.press("ArrowLeft");
  await page.waitFor(".object [aria-selected=true]", "About");
  await page.press("ArrowRight");
  await page.waitFor(".object [aria-selected=true]", "Control");
  expect(await page.evaluate("document.activeElement.textContent")).toBe("Control");
});

test("what was asked for is said for as long as the object has not done it", async () => {
  const fan = owner.announce("fan", { type: ["fan@1"], name: "Slow fan", definition: { inputs: { speed }, outputs: { speed } }, outputs: { speed: { value: 20 } }, onInput: { speed: () => {} } } as never);
  await page.click(".objects button", "Slow fan");
  await page.waitFor(".object .port .out", "20");
  expect(await page.evaluate(`document.querySelector(".object .asked")`)).toBeNull();
  await owner.patch("test-administrator/fan", { inputs: { speed: { value: 70 } } });
  await page.waitFor(".object .asked", "requested: 70 %");
  await page.waitFor(".object .port .out", "20");
  fan.patch({ outputs: { speed: { value: 70 } } } as never);
  await page.waitUntilGone(".object .asked");
});

test("a click on a value opens its history", async () => {
  await page.click(".object .port .out button", "70");
  await page.waitFor("dialog h2", "Speed");
  await page.press("Escape");
  await page.waitUntilGone("dialog");
});

test("how values are sent is not shown in the panel", async () => {
  expect(await page.evaluate(`document.querySelector('.object [aria-label="How values are sent"]')`)).toBeNull();
  expect(await page.evaluate(`document.querySelector(".object").textContent.includes("always sent")`)).toBe(false);
});

test("a call is shown once, with its button where the inputs are", async () => {
  await page.click(".objects button", "Kettle");
  await page.waitFor(".object .port .in button", "Run Boil");
  expect(await rows()).toEqual([{ name: "Boil", in: "Run Boil", out: "" }, { name: "Temperature", out: "20" }, { name: "Error", out: "empty" }] as never);
});

test("what is only read is right beside its name, where the inputs are in the other cards", async () => {
  expect(await page.evaluate(`document.querySelector('.table[aria-label="Readings"] .port .out').offsetLeft - document.querySelector('.table[aria-label="Control"] .port .in').offsetLeft`)).toBe(0);
});

test("a phone and a narrow panel have the same table without the last two columns", async () => {
  await page.click(".objects button", "Reading lamp");
  await page.waitFor(".object .port .name", "Brightness");
  await page.resize(390, 900);
  await page.waitUntil("the width", "innerWidth === 390");
  // The page changes to the look of a phone a little later than its width.
  await page.waitUntilGone(".at-edge");
  expect(await page.evaluate(`[...document.querySelectorAll(".object [role=columnheader]")].filter((heading) => heading.checkVisibility()).map((heading) => heading.textContent)`)).toEqual(["Control", "Input", "Output", "Connection", "Output"]);
  expect(await page.evaluate(`new Set([...document.querySelectorAll(".object [role=tab]")].map((tab) => tab.offsetTop)).size`)).toBe(1);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findStickingOut(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});

test("a text and the button that sends it share the room there is, also on a phone", async () => {
  await page.click(".object .back", "Objects");
  await page.click(".objects button", "Door sign");
  await page.waitFor(".object .port button", "Set Greeting");
  // A small phone.
  await page.resize(360, 740);
  await page.waitUntil("the width", "innerWidth === 360");
  expect(await findStickingOut(page)).toEqual([]);
});
