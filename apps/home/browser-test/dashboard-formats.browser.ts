// @plugins dashboard, history, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

// A dashboard is made for an aspect ratio, and is larger or smaller as a whole on other screens.
let home: TestHome;
let page: Page;
let other: Client;

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
});
afterAll(() => home?.stop());

const heading = (key: string, x: number, y: number, width: number, height = 4) => ({ key, type: "heading", text: `Heading ${key}`, x, y, width, height });
const make = (screen: string, format: string, columns: number, cards: object[]) => other.call("dashboard/dashboards:calls.create", { name: format, layout: { screen, format, columns, cards } } as never) as Promise<string>;
const layoutNow = async (id: string) => ((await other.get(id)) as LiveObject).outputs.layout!.value as { screen: string; format: string; columns: number; cards: { x: number; y: number }[] };
async function show(id: string, more = "") {
  await page.goTo(`${home.address}/#/${id}${more}`);
  await page.reload();
  await page.waitFor("[data-card]");
  await page.standStill();
}
interface Place { left: number; top: number; right: number; bottom: number }
const placeOf = (selector: string): Promise<Place> => page.evaluate(`(() => { const { left, top, right, bottom } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { left, top, right, bottom }; })()`);
/** How far one can scroll. */
const more = (): Promise<number> => page.evaluate(`(() => { const { scrollHeight, clientHeight } = document.querySelector(".scroller"); return scrollHeight - clientHeight; })()`);
const barWidth = (): Promise<number> => page.evaluate(`(() => { const scroller = document.querySelector(".scroller"); return scroller.offsetWidth - scroller.clientWidth; })()`);

// The last row that is wholly on the first screen of a tablet: 12 + 45 * 17 + 9 = 786 of 800 pixels.
const fullTablet = [heading("top", 0, 0, 32), heading("last", 0, 42, 32)];

test("the same aspect ratio looks the same with every resolution, and its first screen does not scroll", async () => {
  const id = await make("tablet", "16:10", 32, fullTablet);
  const seen: number[][] = [];
  for (const width of [1920, 1280, 1000]) {
    await page.resize(width, (width * 10) / 16);
    await show(id, ":full");
    expect([width, await more(), await barWidth()]).toEqual([width, 0, 0]);
    const { left, top, right, bottom } = await placeOf('[data-card="last"]');
    seen.push([left, top, right, bottom].map((place) => Math.round((place / width) * 1000)));
  }
  expect(seen[1]).toEqual(seen[0]!);
  expect(seen[2]).toEqual(seen[0]!);
});

test("a lower screen scrolls, a higher one has room at the bottom, and a much smaller one has the cards placed again", async () => {
  const id = await make("tablet", "16:10", 32, fullTablet);
  await page.resize(1280, 720);
  await show(id, ":full");
  expect(await more()).toBeGreaterThan(40);
  await page.resize(800, 1280);
  await show(id, ":full");
  expect(await more()).toBe(0);
  const last = await placeOf('[data-card="last"]');
  expect(last.right).toBeGreaterThan(780);
  expect(last.bottom).toBeLessThan(510);
  await page.resize(390, 844);
  await show(id, ":full");
  await page.waitFor(".grid.stacked");
});

test("a dashboard that is only a little higher than the screen does not go back and forth with its scroll bar", async () => {
  const id = await make("tablet", "16:10", 32, [heading("last", 0, 43, 32)]);
  for (const height of [795, 797, 799, 800, 801]) {
    await page.resize(1280, height);
    await show(id, ":full");
    const widths: number[] = await page.evaluate(`new Promise((resolve) => { const widths = []; const look = () => { widths.push(document.querySelector(".grid").getBoundingClientRect().width); widths.length < 20 ? requestAnimationFrame(look) : resolve(widths); }; look(); })`);
    expect(new Set(widths).size).toBe(1);
  }
});

test("the editor shows a sheet with the aspect ratio, and a new one is saved", async () => {
  await page.resize(1500, 900);
  const id = await make("tablet", "16:10", 32, [heading("a", 24, 0, 8)]);
  await show(id);
  await page.click(".toolbar button", "Edit");
  await page.waitFor(".end", "16:10, landscape");
  const proportion = async () => {
    const { left, top, right, bottom } = await placeOf(".first-screen");
    return Math.round(((right - left) / (bottom - top)) * 100) / 100;
  };
  expect(await proportion()).toBe(1.6);
  await page.choose('.right [aria-label="Orientation"]', "Portrait");
  await page.waitFor(".end", "16:10, portrait");
  expect(await proportion()).toBe(0.63);
  await page.choose('.right [aria-label="Aspect ratio"]', "4:3");
  await page.waitFor(".end", "4:3, portrait");
  expect(await proportion()).toBe(0.75);
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  expect(await layoutNow(id)).toMatchObject({ screen: "tablet", format: "3:4", columns: 24, cards: [{ x: 0, y: 0 }] });
});

test("a card follows the mouse, whatever the size of the sheet", async () => {
  await page.resize(1300, 800);
  const id = await make("computer", "10:16", 30, [heading("a", 0, 0, 8)]);
  await show(id);
  await page.click(".toolbar button", "Edit");
  await page.waitFor(".grid.editing");
  await page.standStill();
  const before = await placeOf('[data-card="a"]');
  await page.holdMouse('[data-card="a"]');
  await page.moveMouse({ x: 200, y: 150 });
  await page.standStill();
  const after = await placeOf('[data-card="a"]');
  await page.letGoOfMouse();
  // Cards are only in whole steps, of which half of one is at most 20 pixels.
  expect(Math.abs(after.left - before.left - 200)).toBeLessThan(21);
  expect(Math.abs(after.top - before.top - 150)).toBeLessThan(10);
});

test("a saved view of history is read where the mouse is, although the dashboard is smaller than it is drawn", async () => {
  const view = await other.call("history/views:calls.create", { name: "Nothing yet", view: { shown: [{ object: "home-assistant/light.reading_lamp", output: "on" }], period: { length: 3_600_000 } } } as never);
  const id = await make("tablet", "16:10", 32, [{ key: "view", type: "object", object: view, x: 0, y: 0, width: 32, height: 24 }]);
  await page.resize(900, 700);
  await show(id, ":full");
  const drawing = '[data-card="view"] .frame svg';
  await page.waitFor(drawing);
  const [wanted, read]: number[] = await page.evaluate(`(async () => {
    const svg = document.querySelector('${drawing}');
    const { left, top, width, height } = svg.getBoundingClientRect();
    const wanted = left + width * 0.8;
    svg.dispatchEvent(new PointerEvent("pointermove", { clientX: wanted, clientY: top + height / 2, bubbles: true }));
    while (!svg.querySelector(".pointer")) await new Promise(requestAnimationFrame);
    return [wanted, svg.querySelector(".pointer").getBoundingClientRect().left];
  })()`);
  expect(Math.abs(read! - wanted!)).toBeLessThan(2);
});
