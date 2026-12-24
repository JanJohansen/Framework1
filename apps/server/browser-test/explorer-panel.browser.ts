import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findStickingOut, findTooSmall } from "./usable.ts";

// The selected object has a card for each port type: what goes in is on the left, and what comes out on the right. The rest is closed until it
// is opened, so that it is not crowded. Show in Architecture is a small button in the header.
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
/** What the parts of the object are, from the top: the header, then the cards by their titles, and each part that can be opened by its summary. */
const partsOfPanel = (): Promise<string[]> =>
  page.evaluate(`[...document.querySelectorAll("${panel} > :not(.back)")].map((part) => part.tagName === "DETAILS" ? "details:" + part.querySelector("summary").textContent.trim() : part.tagName === "HEADER" ? "header" : part.classList.contains("columns") ? "cards" : part.getAttribute("aria-label"))`);

/** The cards in the order they are seen, with where each begins on the page. */
const cardsOnScreen = (): Promise<{ title: string; x: number; y: number }[]> =>
  page.evaluate(`[...document.querySelectorAll(".object .columns .card")].map((card) => { const { x, y } = card.getBoundingClientRect(); return { title: card.ariaLabel, x, y }; }).sort((first, second) => first.y - second.y || first.x - second.x)`);

test("the cards come first, with what goes in on the left and what comes out on the right, and everything else is below them", async () => {
  await page.resize(1440, 900);
  await page.waitFor('.object [aria-label="Inputs"] .name', "Brightness");
  const parts = await partsOfPanel();
  expect(parts.slice(0, 3)).toEqual(["header", "Show", "cards"]);
  const [inputs, outputs] = await cardsOnScreen();
  expect([inputs!.title, outputs!.title]).toEqual(["Inputs", "Outputs"]);
  expect(inputs!.y).toBe(outputs!.y);
  expect(inputs!.x).toBeLessThan(outputs!.x);
  expect(parts.slice(3).every((part) => part?.startsWith("details:"))).toBe(true);
  expect(parts).toContain("details:Subscribers");
  expect(await page.evaluate(`document.querySelector("main .content .object") !== null`)).toBe(true);
});

test("the header has the name, whether it is online, what is known of it, and a small button to show it in Architecture, which is an icon", async () => {
  expect(await page.evaluate(`document.querySelector(".object header h2").textContent`)).toBe("Reading lamp");
  expect(await page.evaluate(`document.querySelector(".object header code").textContent`)).toBe("home-assistant/device/reading-lamp");
  expect(await page.evaluate(`document.querySelector(".object header .online").textContent`)).toBe("Online");
  const facts = await page.evaluate(`[...document.querySelectorAll(".object .facts > div")].map((fact) => fact.querySelector("dt").textContent + ": " + [...fact.querySelectorAll("dd > *")].map((value) => value.textContent).join(", "))`);
  expect(facts).toEqual(["Room: Living room", "Type: Light, Switchable, Dimmable light, Device", "Owner: Home Assistant", "ID: home-assistant/device/reading-lamp"]);
  const button = await page.evaluate(`(() => { const found = document.querySelector('.object header button[aria-label="Show in Architecture"]'); return found && { text: found.textContent.trim(), title: found.title }; })()`);
  expect(button).toEqual({ text: "", title: "Show in Architecture" });
});

test("how values are sent is not shown in the panel", async () => {
  expect(await page.evaluate(`document.querySelector('.object [aria-label="How values are sent"]')`)).toBeNull();
  expect(await page.evaluate(`document.querySelector(".object").textContent.includes("always sent")`)).toBe(false);
});

test("the sections that are not needed to use the object are closed until they are opened", async () => {
  expect(await page.evaluate(`[...document.querySelectorAll(".object details")].some((part) => part.open)`)).toBe(false);
  await page.click(".object summary", "Subscribers");
  await page.waitFor(".object details[open]", "This browser");
});

test("an input shows what it is now, and has its own control and button, once", async () => {
  const inputs = await page.evaluate(`document.querySelectorAll('.object [aria-label="Inputs"] li').length`);
  expect(inputs).toBeGreaterThan(0);
  const onRow = await page.evaluate(`[...document.querySelectorAll('.object [aria-label="Inputs"] .port')].find((row) => row.querySelector(".name")?.textContent.trim() === "On")?.textContent.replace(/\\s+/g, " ").trim()`);
  expect(onRow).toContain("false");
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Inputs"] button[role="switch"][aria-label="On"]').length`)).toBe(1);
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Inputs"] input[type="range"][aria-label="Brightness"]').length`)).toBe(1);
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Inputs"] button[aria-label^="Set "]').length`)).toBe(0);
  await page.waitFor(`.object [aria-label="Inputs"] #input-on`);
});

test("a call is shown once, in its own section, with its button", async () => {
  await page.click(".objects button", "Kettle");
  await page.waitFor(".object header", "Kettle");
  await page.waitFor('.object [aria-label="Calls"] button', "Run Boil");
  expect((await cardsOnScreen()).map(({ title }) => title).sort()).toEqual(["Calls", "Outputs"]);
  expect(await page.evaluate(`document.querySelectorAll('.object [aria-label="Calls"]').length`)).toBe(1);
  expect(await page.evaluate(`document.querySelector('.object [aria-label="Calls"]').querySelector('button[aria-label="Run Boil"]') !== null`)).toBe(true);
});

test("a button above the cards shows one of them alone, and All shows them again", async () => {
  await page.click(".object .choice button", "Calls");
  await page.waitUntil("one card", `document.querySelectorAll(".object .columns .card").length === 1`);
  expect((await cardsOnScreen()).map(({ title }) => title)).toEqual(["Calls"]);
  await page.click(".object .choice button", "All");
  await page.waitUntil("both cards", `document.querySelectorAll(".object .columns .card").length === 2`);
});

test("the value or the control is at the right edge of its row, on the row of its name, also on a phone", async () => {
  await page.click(".objects button", "Reading lamp");
  await page.waitFor('.object [aria-label="Inputs"] .name', "Brightness");
  // How far each value ends from the edge of its card, or from the clock at the end of an output, and how far its middle is from that of the name.
  const places = () =>
    page.evaluate(`[...document.querySelectorAll(".object .port")].map((port) => { const [row, name, value] = [port, port.querySelector(".name"), port.querySelector(".value")].map((part) => part.getBoundingClientRect()); const clock = port.querySelector(".clock")?.getBoundingClientRect(); return { hasClock: !!clock, fromEdge: Math.round((clock?.left ?? row.right) - value.right), apart: Math.round(Math.abs(name.y + name.height / 2 - value.y - value.height / 2)) }; })`);
  for (const [width, fromEdge] of [[1440, 16], [390, 13]] as const) {
    await page.resize(width, 900);
    await page.waitUntil("the width", `innerWidth === ${width}`);
    const found: { hasClock: boolean; fromEdge: number; apart: number }[] = await places();
    expect(found.length).toBeGreaterThan(3);
    for (const place of found) {
      expect(place.fromEdge).toBe(place.hasClock ? 16 : fromEdge);
      expect(place.apart).toBeLessThan(3);
    }
  }
  // One column, with what is used most first.
  const cards = await cardsOnScreen();
  expect(cards.map(({ title }) => title)).toEqual(["Inputs", "Outputs"]);
  expect(cards[0]!.x).toBe(cards[1]!.x);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findStickingOut(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});

test("a text and the button that sends it share the room there is, also on a phone", async () => {
  await page.click(".object .back", "Objects");
  await page.click(".objects button", "Door sign");
  await page.waitFor('.object [aria-label="Inputs"] button', "Set Greeting");
  // A small phone.
  await page.resize(360, 740);
  await page.waitUntil("the width", "innerWidth === 360");
  expect(await findStickingOut(page)).toEqual([]);
});
