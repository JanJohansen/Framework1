import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import { demoPlugin } from "../src/installed-plugins.ts";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

// What has a look as a node in a flow has the same one on a dashboard. The demo plugin has made one for its heat pump, and knows nothing about dashboards.
let home: TestHome;
let page: Page;
let other: Client;
let flow: string;

beforeAll(async () => {
  home = await startTestHome({ plugins: [demoPlugin] });
  other = await home.connectAdministrator();
  flow = (await other.call("flow/engine:calls.create", { name: "Warm water" } as never)) as string;
  const nodes = [{ id: "n1", x: 0, y: 0, type: "flow.button@1", settings: {}, name: "Boost" }, { id: "n2", x: 0, y: 300, type: "flow.slider@1", settings: { min: 10, max: 30, unit: "°C" }, name: "Wanted" }];
  await other.call(`${flow}:calls.saveDraft` as never, { drawing: { nodes, links: [] } } as never);
  await other.call(`${flow}:calls.deploy` as never, {} as never);
  page = await home.openAsAdministrator();
  // A page that has just come opens its first entry, which would replace an address that is given before that.
  await waitForEntries(page, 6);
  await page.resize(1280, 900);
});
afterAll(() => home?.stop());

const card = (key: string, more = "") => `[data-card="${key}"] ${more}`;
const count = (selector: string): Promise<number> => page.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
const boxOf = (selector: string): Promise<{ left: number; top: number; width: number; height: number }> =>
  page.evaluate(`(() => { const { left, top, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { left, top, width, height }; })()`);
async function show(cards: object[]): Promise<string> {
  const board = (await other.call("dashboard/dashboards:calls.create", { name: "Looks", layout: { screen: "computer", columns: 48, cards } } as never)) as string;
  await page.goTo(`${home.address}/#/dashboard/${board.split("/")[1]}`);
  await page.reload();
  return board;
}
const object = (key: string, id: string, [x, y, width, height]: [number, number, number, number], more: object = {}) => ({ key, x, y, width, height, type: "object", object: id, ...more });

test("a button from a flow fills its card, also the smallest one, and presses the button in the flow", async () => {
  await show([object("c1", `${flow}/n1`, [0, 0, 8, 6]), object("c2", `${flow}/n1`, [8, 0, 3, 3], { name: "Go" })]);
  await page.waitFor(card("c1", ".press"), "Boost");
  await page.waitFor(card("c2", ".press"), "Go");
  expect(await count(card("c1", ".heading"))).toBe(0);
  for (const key of ["c1", "c2"]) {
    const [around, button] = [await boxOf(card(key).trim()), await boxOf(card(key, ".press"))];
    // The same edge on every side, and nothing outside the card.
    expect([button.left - around.left, button.top - around.top]).toEqual([7, 7]);
    expect([around.width - button.width, around.height - button.height].map(Math.round)).toEqual([14, 14]);
  }
  let isPressed = false;
  other.subscribe(`${flow}/n1:outputs.pressed`).onEvent(() => (isPressed = true));
  await Bun.sleep(200);
  await page.click(card("c2", ".press"));
  await page.waitUntilGone(card("c2", '[role="alert"]'));
  for (let tries = 0; !isPressed && tries < 200; tries++) await Bun.sleep(10);
  expect(isPressed).toBe(true);
});

test("a slider from a flow has its settings and moves the one in the flow, and its name leads there", async () => {
  await show([object("c1", `${flow}/n2`, [0, 0, 12, 6])]);
  await page.waitFor(card("c1", 'input[type="range"]'));
  expect(await page.evaluate(`(() => { const { min, max } = document.querySelector(${JSON.stringify(card("c1", 'input[type="range"]'))}); return [min, max]; })()`)).toEqual(["10", "30"]);
  await page.waitFor(card("c1", ".heading"), "Wanted");
  await other.patch(`${flow}/n2`, { inputs: { value: { value: 21 } } } as never);
  await page.waitUntil("the slider to follow", `document.querySelector(${JSON.stringify(card("c1", 'input[type="range"]'))}).value === "21"`);
  await page.click(card("c1", ".name"));
  await page.waitUntil("the flow", `decodeURIComponent(location.hash) === "#/flow/${flow.split("/")[1]}:selected=n2"`);
});

test("a device of any plugin has the look of its node, and one can choose the generic one", async () => {
  const pump = Object.values((await other.get({ owner: "demo" })) as unknown as Record<string, LiveObject>).find(({ name }) => name === "Made-up heat pump")!.id;
  const board = await show([object("c1", pump, [0, 0, 12, 8])]);
  await page.waitFor(card("c1", ".climate"), "°C inside");
  await page.waitFor(card("c1", ".heading"), "Made-up heat pump");
  expect(await count(card("c1", ".port"))).toBe(0);
  await page.click(card("c1", '[aria-label="Warmer"]'));
  await page.waitFor(card("c1", ".wanted"), "22°");
  await page.click(".toolbar button", "Edit");
  await page.click(card("c1"));
  await page.choose('.right [aria-label="Look"]', "Generic");
  await page.waitFor(card("c1", ".port"));
  await page.waitUntilGone(card("c1", ".climate"));
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  expect(((await other.get(board)) as LiveObject).outputs.layout!.value).toMatchObject({ cards: [{ look: "generic" }] });
});

test("what can be added is filtered by where it comes from, and a button is small from the start", async () => {
  const board = await show([]);
  await page.click(".toolbar button", "Edit");
  await page.waitFor(".picker .name", "Boost");
  const sources: string[] = await page.evaluate(`[...document.querySelectorAll('.picker [aria-label="From"] option')].map(({ textContent }) => textContent)`);
  expect(sources).toEqual(expect.arrayContaining(["All plugins", "Demo", "Flows", "Home Assistant"]));
  await page.choose('.picker [aria-label="From"]', "Flows");
  await page.waitUntilGone(".picker .name", "Made-up heat pump");
  await page.click(".picker .name", "Boost");
  await page.waitFor(card("c1", ".press"), "Boost");
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  expect(((await other.get(board)) as LiveObject).outputs.layout!.value).toMatchObject({ cards: [{ width: 4, height: 6 }] });
});

test("one chooses which parts of a look are shown, and the panel says what the card is about", async () => {
  const pump = Object.values((await other.get({ owner: "demo" })) as unknown as Record<string, LiveObject>).find(({ name }) => name === "Made-up heat pump")!.id;
  const board = await show([object("c1", pump, [0, 0, 14, 16]), object("c2", `${flow}/n2`, [14, 0, 12, 8]), object("c3", `${flow}/n1`, [26, 0, 8, 6])]);
  await page.waitFor(card("c1", ".climate"));
  await page.click(".toolbar button", "Edit");
  await page.click(card("c1"));
  await page.waitFor(".right", "Object");
  await page.waitFor(".right .about", "Made-up heat pump, from Demo");
  await page.click(".right fieldset label", "Heading");
  await page.waitUntilGone(card("c1", ".heading"));
  await page.click(".right fieldset label", "Wanted temperature");
  await page.waitFor(card("c1", ".port"), "Wanted temperature");
  await page.waitFor(card("c1", ".climate"));
  // The look has removed it, so it cannot be chosen.
  expect(await page.evaluate(`[...document.querySelectorAll(".right fieldset label")].some(({ textContent }) => textContent.includes("Service code"))`)).toBe(false);
  await page.click(".right fieldset label", "Body");
  await page.waitUntilGone(card("c1", ".climate"));
  await page.click(card("c2"));
  await page.waitFor(".right", "Flow node");
  await page.waitFor(".right .about", "Wanted, in the flow Warm water");
  // All of the button is one part.
  await page.click(card("c3"));
  await page.waitFor(".right", "fills the whole card");
  expect(await count(".right fieldset")).toBe(0);
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  const [saved] = (((await other.get(board)) as LiveObject).outputs.layout!.value as { cards: { ports: string[]; hides: string[] }[] }).cards;
  expect(saved!.hides).toEqual(["heading", "body"]);
  expect(saved!.ports.length).toBe(1);
  await page.click(".toolbar button", "Edit");
  await page.click(card("c1"));
  await page.click(".right button", "As from the start");
  await page.waitFor(card("c1", ".climate"));
  await page.waitFor(card("c1", ".heading"));
  await page.waitUntilGone(card("c1", ".port"));
  await page.click(".toolbar button", "Cancel");
});
