// @plugins dashboard, explorer, home-assistant
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { chooseFilter, startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

// Groups, which find their objects by themselves and grow, and links to other pages.
let home: TestHome;
let page: Page;
let other: Client;

const announceLamp = (id: string, name: string, room?: string) =>
  other.announce(id, {
    type: ["light@1", "switchable@1"],
    name,
    ...(room && { tags: { room: [room] } }),
    definition: { outputs: { [`number-${id}_level`]: { portType: "state", valueType: "number@1", name: "Level" } } },
    inputs: { on: {} },
    outputs: { on: { value: false }, ...(id !== "hall" && { [`number-${id}_level`]: { value: 5 } }) },
    onInput: { on: () => {} },
  } as never);

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  announceLamp("ceiling", "Ceiling", "Attic");
  announceLamp("window", "Window", "Attic");
  announceLamp("hall", "Hall lamp", "Hall");
  page = await home.openAsAdministrator();
  // A page that has just come opens its first entry, which would replace an address that is given before that.
  await waitForEntries(page, 6);
});
afterAll(() => home?.stop());
beforeEach(() => page.resize(1280, 900));

type Cards = Record<string, unknown>[];
const cardsNow = async (id: string) => (((await other.get(id)) as LiveObject).outputs.layout!.value as { cards: Cards }).cards;
const make = (name: string, cards: object[]) => other.call("dashboard/dashboards:calls.create", { name, layout: { screen: "computer", columns: 48, cards } } as never) as Promise<string>;
async function show(board: string, more = "") {
  await page.goTo(`${home.address}/#/${board}${more}`);
  await page.reload();
}
const card = (key: string, more = "") => `[data-card="${key}"] ${more}`;
const item = (object: string, more = "") => `[data-object="test-administrator/${object}"] ${more}`;
const own = { owner: "test-administrator" };
const group = (more: object = {}) => ({ key: "c1", x: 0, y: 0, width: 48, height: 6, type: "group", find: { ...own, tags: { room: "Attic" } }, each: { width: 12, height: 8 }, ...more });
const heading = (key: string, [x, y, width]: [number, number, number]) => ({ key, x, y, width, height: 4, type: "heading", text: key });
const rowOf = (key: string): Promise<number> => page.evaluate(`parseFloat(document.querySelector(${JSON.stringify(card(key).trim())}).style.top) / 17`);
const untilRow = (key: string, row: number) => page.waitUntil(`${key} in row ${row}`, `Math.round(parseFloat(document.querySelector(${JSON.stringify(card(key).trim())})?.style.top) / 17) === ${row}`);
const save = async () => {
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
};

test("a group is added with the filters that are chosen, and what it leaves out is saved", async () => {
  const board = await make("Lamps", []);
  await show(board);
  await page.click(".toolbar button", "Edit");
  await chooseFilter(page, ".picker", "Type", "Lamps");
  await chooseFilter(page, ".picker", "Room", "Attic");
  await page.waitUntilGone(".picker .name", "Hall lamp");
  await page.click(".picker button", "Group");
  await page.waitFor(".right", "Group");
  await page.waitFor(card("c1", "h2"), "Lamps, Attic");
  await page.waitFor(item("window", ".name"), "Window");
  await page.click('.right [aria-label="Clear Room"]');
  await page.waitFor(item("hall", ".name"), "Hall lamp");
  // Each lamp has its own name for the port, and it is one choice for all that call it the same. The lamp in the hall has none.
  expect(await page.evaluate(`[...document.querySelectorAll(".right .ports label")].filter(({ textContent }) => textContent.includes("Level")).map(({ textContent }) => textContent.trim().replace(/\\s+/g, " "))`)).toHaveLength(1);
  await page.waitFor(".right .ports label", "of");
  await page.click(".right .ports label", "Level");
  for (const lamp of ["ceiling", "window"]) await page.waitUntilGone(item(lamp, ".label"), "Level");
  await page.click(".right .ports label", "Level");
  for (const lamp of ["ceiling", "window"]) await page.waitFor(item(lamp, ".label"), "Level");
  await page.click(".right .found label", "Window");
  await page.waitUntilGone(item("window"));
  await page.choose('.right [aria-label="Headings"]', "Room");
  await page.waitFor(card("c1", "h3"), "Hall");
  await page.click(".right .ports label", "Level");
  await page.waitUntilGone(item("ceiling", ".label"), "Level");
  await page.type('.right .size label:nth-child(2) input', "6");
  await page.waitUntil("lower cards", `document.querySelector(${JSON.stringify(item("ceiling").trim())}).offsetHeight === 94`);
  await save();
  expect(await cardsNow(board)).toMatchObject([{ type: "group", find: { type: "light@1" }, leavesOut: ["test-administrator/window"], headings: "room", each: { width: 12, height: 6 } }]);
  expect(((await cardsNow(board))[0] as { each: { ports: string[] } }).each.ports).not.toContain("Level");
});

test("a lamp that comes later appears by itself, what is below moves down and back, and the saved places stay", async () => {
  const board = await make("Attic", [group({ each: { width: 24, height: 8 } }), heading("c2", [0, 6, 48])]);
  await show(board);
  await page.waitFor(item("window", '[role="switch"]'));
  await untilRow("c2", 10);
  const late = announceLamp("late", "Late lamp", "Attic");
  await page.waitFor(item("late"));
  await untilRow("c2", 18);
  await page.click(".toolbar button", "Edit");
  await page.waitFor(".grid.editing");
  expect(Math.round(await rowOf("c2"))).toBe(18);
  // A card is where one lets it go, although the group is higher than what is saved.
  await page.evaluate(`document.querySelector('${card("c2").trim()}').focus()`);
  await page.press("ArrowDown");
  await untilRow("c2", 19);
  await save();
  expect(await cardsNow(board)).toMatchObject([{ y: 0, height: 6 }, { y: 7 }]);
  late.remove();
  await page.waitUntilGone(item("late"));
  await untilRow("c2", 11);
});

test("the heading of a group shows the values that are chosen, and a lamp that is lost says since when", async () => {
  const cellar = await home.connectAdministrator("cellar");
  const measured = Date.now() - 3 * 60 * 60_000;
  const sensor = "cellar/sensor";
  cellar.announce("sensor", { type: ["sensor@1"], name: "Attic climate", tags: { room: ["Attic"] }, definition: { outputs: { temperature: { portType: "state", valueType: { type: "number@1", unit: "°C" }, name: "Temperature" } } }, outputs: { temperature: { value: 21.5, ts: measured } } } as never);
  const board = await make("Attic with values", [group(), { key: "c2", x: 0, y: 20, width: 12, height: 8, type: "object", object: sensor }, { key: "c3", x: 12, y: 20, width: 12, height: 8, type: "value", object: sensor, output: "temperature" }]);
  await show(board);
  await page.click(".toolbar button", "Edit");
  await page.click(card("c1", "h2"));
  // What is in the same room is the first in the list.
  await page.choose('.right [aria-label="Object with a value for the heading"]', "Attic climate, Attic");
  await page.click('.right [aria-label="Values"] button', "Temperature");
  await page.waitFor(card("c1", "h2 .heading-value"), "21.5 °C");
  await save();
  expect(await cardsNow(board)).toMatchObject([{ values: [{ object: sensor, output: "temperature" }] }, {}, {}]);
  expect(await findUnreadable(page)).toEqual([]);

  cellar.close();
  // In the time of the page, which can be another than that of the test.
  const lastSeen: string = await page.evaluate(`"Last seen " + new Date(${measured}).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" })`);
  for (const key of ["c2", "c3"]) {
    await page.waitFor(card(key, ".offline"), "Does not answer");
    await page.waitFor(card(key, ".offline"), lastSeen);
  }
  await page.waitFor(card("c1", "h2 .heading-value"), "Does not answer");
  expect(await findUnreadable(page)).toEqual([]);
});

test("beside a narrower group, the cards after it come in order, and an empty group says so", async () => {
  const board = await make("Beside", [group({ width: 24, each: { width: 24, height: 8 } }), heading("c2", [0, 6, 12]), heading("c3", [12, 6, 12]), { ...group({ find: { tags: { room: "Nowhere" } } }), key: "c4", y: 30 }, { ...group({ find: {} }), key: "c5", y: 40 }]);
  await show(board);
  await page.waitFor(item("window"));
  await untilRow("c2", 6);
  const lefts: number[] = await page.evaluate(`["c2", "c3"].map((key) => parseFloat(document.querySelector('[data-card="' + key + '"]').style.left))`);
  const column: number = await page.evaluate(`parseFloat(document.querySelector(".grid").style.getPropertyValue("--column"))`);
  expect(lefts.map((left) => Math.round(left / column))).toEqual([24, 36]);
  await page.waitFor(card("c4", "p"), "nothing to show");
  await page.waitFor(card("c5", "p"), "Choose what the group is to show");
});

test("on a phone, a group has its cards below each other", async () => {
  const board = await make("Phone", [group(), heading("c2", [0, 6, 48])]);
  await page.resize(390, 844);
  await show(board);
  await page.waitFor(item("window"));
  const boxes: { left: number; top: number; width: number; bottom: number }[] = await page.evaluate(`[...document.querySelectorAll("[data-object], [data-card=c2]")].map((each) => { const { left, top, width, bottom } = each.getBoundingClientRect(); return { left, top, width, bottom }; })`);
  expect(new Set(boxes.map(({ left }) => Math.round(left))).size).toBe(1);
  for (let index = 1; index < boxes.length; index++) expect(boxes[index]!.top).toBeGreaterThanOrEqual(boxes[index - 1]!.bottom);
  expect(boxes[0]!.width).toBeGreaterThan(300);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);
});

test("a link leads to another dashboard, also in full screen, or to any page", async () => {
  const kitchen = await make("Kitchen", [heading("c1", [0, 0, 48])]);
  const board = await make("Start", []);
  await show(board);
  await page.click(".toolbar button", "Edit");
  await page.click(".picker button", "Page link");
  await page.waitFor(card("c1"), "Choose where it leads");
  await page.choose('.right [aria-label="Leads to"]', "Kitchen");
  await page.waitFor(card("c1", "a"), "Kitchen");
  await page.waitFor(card("c1", ".arrow"));
  const textSize = () => page.evaluate(`parseFloat(getComputedStyle(document.querySelector('${card("c1", "a")}')).fontSize)`);
  const usualSize: number = await textSize();
  await page.choose('.right [aria-label="Text size"]', "Very large");
  await page.click('.right .icons [aria-label="Pot"]');
  await page.waitFor(card("c1", ".with-icon svg"));
  await page.waitUntilGone(card("c1", ".arrow"));
  expect(await textSize()).toBeGreaterThan(2 * usualSize);
  await page.click(".picker button", "Page link");
  await page.waitFor(card("c2"));
  await page.choose('.right [aria-label="Leads to"]', "Another page");
  await page.type(".right input[inputmode]", "javascript:alert(1)");
  await page.waitFor(".right .problem", "This is no address");
  await page.type(".right input[inputmode]", `${home.address}/#/explorer/f1`);
  await page.waitFor(card("c2", 'a[href="#/explorer/f1"]'));
  await page.type(".right input[inputmode]", "https://example.com/weather");
  await page.waitFor(card("c2", 'a[target="_blank"]'), "example.com/weather");
  await save();
  expect(await cardsNow(board)).toMatchObject([{ type: "page-link", to: `#/${kitchen}`, icon: "pot", textSize: "largest" }, { type: "page-link", to: "https://example.com/weather" }]);
  expect(await findUnreadable(page)).toEqual([]);
  await page.click(card("c1", "a"));
  await page.waitUntil("the kitchen", `location.hash === "#/${kitchen}"`);
  await show(board, ":full");
  await page.click(card("c1", "a"));
  await page.waitUntil("the kitchen in full screen", `decodeURIComponent(location.hash) === "#/${kitchen}:full"`);
  await other.call(`${kitchen}:calls.remove` as never, {} as never);
  await show(board);
  await page.waitFor(card("c1"), "The dashboard is gone");
});
