// @plugins dashboard, explorer, history, home-assistant
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { defineType, type Client, type LiveObject } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { chooseFilter, settle, startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

// Dashboards: making one, using what is on it, arranging the cards, narrow screens, saved views of history, folders and the full screen.
let home: TestHome;
let page: Page;
let other: Client;

const minute = 60_000;
const lamp = "home-assistant/device/reading-lamp";
const pump = "test-administrator/pump";
const state = (name: string, valueType: unknown) => ({ portType: "state", valueType, name, recording: true });

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  const now = Date.now();
  const announced = other.announce("pump", {
    name: "Heat pump",
    type: [defineType({ name: "test-administrator.pump@1", outputs: {} })],
    definition: { outputs: { temperature: state("Temperature", { type: "number@1", unit: "°C" }), running: state("Running", "boolean@1") }, calls: { defrost: { name: "Defrost" } } },
    outputs: { temperature: { value: 20, ts: now - 50 * minute }, running: { value: true, ts: now - 50 * minute } },
    onCall: { defrost: () => announced.patch({ outputs: { running: { value: false } } }) },
  } as never);
  await settle(other);
  announced.patch({ outputs: { temperature: { value: 24.5, ts: now - 30 * minute } } });
  page = await home.openAsAdministrator();
  // A page that has just come opens its first entry, which would replace an address that is given before that.
  await waitForEntries(page, 6);
});
afterAll(() => home.stop());
beforeEach(() => page.resize(1280, 900));

type Cards = { key: string; x: number; y: number; width: number; height: number; type: string }[];
const layoutNow = async (id: string) => ((await other.get(id)) as LiveObject).outputs.layout!.value as { screen: string; cards: Cards };
const placesNow = async (id: string) => (await layoutNow(id)).cards.map(({ key, x, y, width, height }) => `${key} ${x},${y} ${width}x${height}`);
const make = (name: string, cards: object[], screen = "computer") => other.call("dashboard/dashboards:calls.create", { name, layout: { screen, cards } } as never) as Promise<string>;
async function goTo(path: string) {
  await page.goTo(`${home.address}/#/dashboard${path}`);
  await page.reload();
}
const untilHash = (wanted: string) => page.waitUntil(`the address ${wanted}`, `decodeURIComponent(location.hash) === ${JSON.stringify(wanted)}`);
const card = (key: string, more = "") => `[data-card="${key}"] ${more}`;
const places = (): Promise<string[]> =>
  page.evaluate(`[...document.querySelectorAll("[data-card]")].map((card) => { const { left, top, width } = card.getBoundingClientRect(); return card.dataset.card + " " + Math.round(left) + "," + Math.round(top) + " " + Math.round(width); })`);
/** The cards glide to their places. */
const settled = () => page.standStill();

test("a dashboard is made in the tree, and a device and a value are put on it", async () => {
  await goTo("");
  await page.waitFor(".tree", "There are no dashboards yet");
  await page.click(".tree button", "New dashboard");
  await page.type('[aria-label="Name of the new dashboard"]', "Living room");
  await page.press("Enter");
  // An empty one has nothing to look at, so it is edited at once.
  await page.waitFor(".toolbar button", "Save");
  await untilHash("#/dashboard/board-1");
  await page.type(".picker input", "reading");
  await page.click(".picker .name", "Reading lamp");
  await page.waitFor(card("c1"), "Reading lamp");
  await page.type(".picker input", "pump");
  await page.click(".picker .more");
  await page.click(".picker ul ul button", "Temperature");
  await page.waitFor(card("c2", ".value"), "24.5 °C");
  expect((await layoutNow("dashboard/board-1")).cards).toEqual([]);
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  expect(await layoutNow("dashboard/board-1")).toEqual({
    screen: "computer",
    format: "16:9",
    columns: 48,
    cards: [
      { key: "c1", x: 0, y: 0, width: 12, height: 7, type: "object", object: lamp },
      { key: "c2", x: 12, y: 0, width: 8, height: 8, type: "value", object: pump, output: "temperature" },
    ],
  } as never);
});

test("what is on a card is used, and shows what the device does", async () => {
  // The one that was open last.
  await page.click("nav a", "Explorer");
  await page.waitUntilGone(".grid");
  await page.click("nav a", "Dashboards");
  await untilHash("#/dashboard/board-1");
  await page.waitFor(card("c1", ".label"), "Brightness");
  const isOn = `document.querySelector(${JSON.stringify(card("c1", '[role="switch"]'))}).ariaChecked === "true"`;
  const before: boolean = await page.evaluate(isOn);
  await page.click(card("c1", '[role="switch"]'));
  await page.waitUntil("the lamp to be switched", `(${isOn}) === ${!before}`);
  // The switch follows the finger at once, and the call arrives a little later.
  while (home.homeAssistant.calls.length === 0) await Bun.sleep(10);
  expect(home.homeAssistant.calls.at(-1)).toMatchObject({ entityId: "light.reading_lamp" });
  await page.waitFor(card("c2", ".graph path.line"));
  await page.click(card("c1", ".name"));
  await untilHash(`#/explorer/${lamp}`);
  await page.goBack();
  await page.click(card("c2", ".value-card"));
  await untilHash(`#/history/browse:show=${pump}.temperature`);
  await page.goBack();
  await page.waitFor(card("c2"));
});

test("a call is a button, and an object that is gone or offline says so", async () => {
  const board = await make("Pump", [
    { key: "c1", x: 0, y: 0, width: 3, height: 3, type: "object", object: pump, ports: ["running", "defrost"] },
    { key: "c2", x: 3, y: 0, width: 3, height: 2, type: "object", object: "hue/gone", name: "Old lamp" },
    { key: "c3", x: 6, y: 0, width: 3, height: 2, type: "value", object: "hue/gone", output: "on" },
  ]);
  await goTo(`/${board.split("/")[1]}`);
  await page.waitFor(card("c1", ".value"), "true");
  await page.click(card("c1", "button"), "Defrost");
  await page.waitFor(card("c1", ".value"), "false");
  await page.waitFor(card("c2"), "Old lamp");
  await page.waitFor(card("c2"), "no such object any more");
  await page.waitFor(card("c3"), "Gone");
});

test("cards are moved and resized with the mouse and the keyboard, and only Save keeps it", async () => {
  await goTo("/board-1");
  await page.waitFor(card("c2", ".value"));
  await page.click(".toolbar button", "Edit");
  await page.waitFor(".grid.editing");
  await settled();
  const [first] = await places();
  // In the pixels of the screen, where the dashboard is smaller than it is drawn.
  const step: { scale: number; column: number; row: number } = await page.evaluate(`(() => { const grid = document.querySelector(".grid"); const scale = grid.getBoundingClientRect().width / grid.offsetWidth; return { scale, column: scale * parseFloat(grid.style.getPropertyValue("--column")), row: scale * parseFloat(grid.style.getPropertyValue("--row")) }; })()`);
  await page.holdMouse(card("c1"));
  await page.moveMouse({ x: step.column * 8, y: step.row * 4 });
  await settled();
  expect((await places())[1]).not.toBe(first);
  // Over the other card, which moves down, and comes back when the first one is moved on.
  await page.waitUntil("the other card to be pushed", `parseFloat(document.querySelector('${card("c2").trim()}').style.top) > ${(10 * step.row) / step.scale}`);
  await page.moveMouse({ x: -step.column * 8, y: step.row * 4 });
  await page.waitUntil("the other card to be back", `parseFloat(document.querySelector('${card("c2").trim()}').style.top) === 0`);
  await page.letGoOfMouse();
  await settled();
  await page.holdMouse(card("c1", ".corner"));
  await page.moveMouse({ x: step.column * 4, y: step.row * 4 });
  await page.letGoOfMouse();
  // The focus is on the card, so the keys are for it.
  await page.evaluate(`document.querySelector('${card("c2").trim()}').focus()`);
  await page.press("ArrowRight");
  await page.press("ArrowRight", "Alt");
  expect(await placesNow("dashboard/board-1")).toEqual(["c1 0,0 12x7", "c2 12,0 8x8"]);
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  expect(await placesNow("dashboard/board-1")).toEqual(["c1 0,8 16x11", "c2 13,0 9x8"]);
  await page.click(".toolbar button", "Edit");
  await page.click(card("c2"));
  await page.click(".right button", "Remove the card");
  await page.waitUntilGone(card("c2"));
  await page.click(".toolbar button", "Cancel");
  await page.waitFor(card("c2", ".value"));
});

test("a finger moves a card only when the card is selected, since it otherwise scrolls the page", async () => {
  const board = await make("Tablet", [{ key: "c1", x: 0, y: 0, width: 3, height: 2, type: "object", object: lamp }], "tablet");
  await goTo(`/${board.split("/")[1]}`);
  await page.click(".toolbar button", "Edit");
  await page.waitFor(".grid.editing");
  const top = `parseFloat(document.querySelector('${card("c1").trim()}').style.top)`;
  // In the pixels of the screen, where the sheet is smaller than it is drawn. The panels take their room first, which makes it smaller still.
  await page.waitFor(".right");
  await settled();
  const scale: number = await page.evaluate(`parseFloat(document.querySelector(".sheet").style.scale)`);
  await page.dragFinger(card("c1"), { x: 0, y: 136 * scale });
  await page.waitFor(card("c1").trim() + ".selected");
  expect(await page.evaluate(top)).toBe(0);
  await page.dragFinger(card("c1"), { x: 0, y: 136 * scale });
  await page.waitUntil("the card to be eight rows down", `${top} === 136`);
  await settled();
  await page.dragFinger(card("c1", ".corner"), { x: 0, y: 68 * scale });
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  expect(await placesNow(board)).toEqual(["c1 0,8 12x12"]);
});

test("one chooses what a card shows, and what is not saved is still there after a visit elsewhere", async () => {
  await goTo("/board-1");
  await page.click(".toolbar button", "Edit");
  await page.click(card("c1"));
  await page.waitFor(".right label", "Brightness");
  await page.click(".right fieldset label", "Brightness");
  await page.waitUntilGone(card("c1", ".label"), "Brightness");
  await page.type(".right .field input", "Corner");
  await page.waitFor(card("c1", ".name"), "Corner");
  await page.click(card("c2"));
  await page.choose('.right [aria-label="Shown as"]', "Only the value");
  await page.waitUntilGone(card("c2", ".graph"));
  await page.click("nav a", "Explorer");
  await page.waitUntilGone(".grid");
  await page.click("nav a", "Dashboards");
  await page.waitFor(card("c1", ".name"), "Corner");
  // Somebody else saves it meanwhile.
  const theirs = await layoutNow("dashboard/board-1");
  await other.call("dashboard/board-1:calls.save", { layout: { ...theirs, cards: theirs.cards.slice(0, 1) } } as never);
  await page.waitFor(".notice", "Somebody else has changed this dashboard");
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  expect((await layoutNow("dashboard/board-1")).cards).toMatchObject([{ key: "c1", name: "Corner", ports: ["on"] }, { key: "c2", hidesGraph: true }]);
});

test("a saved view of history is drawn on a card, and its name leads to it", async () => {
  const view = (await other.call("history/views:calls.create", { name: "Warmth", view: { shown: [{ object: pump, output: "temperature" }, { object: pump, output: "running" }], period: { length: 60 * minute } } } as never)) as string;
  await goTo("/board-1");
  await page.click(".toolbar button", "Edit");
  await chooseFilter(page, ".picker", "From", "History");
  await page.click(".picker .name", "Warmth");
  await page.waitFor(card("c3", "path.line"));
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  await page.waitFor(card("c3"), "Temperature");
  // All of it fits in the card.
  expect(await page.evaluate(`(() => { const body = document.querySelector('${card("c3", ".body").trim()}'); return body.scrollHeight - body.clientHeight; })()`)).toBeLessThanOrEqual(0);
  await page.click(card("c3", ".name"));
  await untilHash(`#/history/browse:view=${view}`);
});

test("on a phone, the cards are below each other as they are read, and nothing is edited", async () => {
  await page.resize(390, 844);
  await goTo("/board-1");
  await page.waitFor(card("c3", "path.line"));
  // The second and the third are at the top of the grid, so they are read first.
  expect((await places()).map((place) => place.split(" ")[0])).toEqual(["c2", "c3", "c1"]);
  const lefts = (await places()).map((place) => place.split(" ")[1]!.split(",")[0]);
  expect(new Set(lefts).size).toBe(1);
  await page.waitUntilGone(".toolbar button", "Edit");
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);
});

test("F11 and the button show only what is on the dashboard, do the same each time, and leave the browser alone", async () => {
  await goTo("/board-1");
  await page.waitFor(card("c1"));
  await page.evaluate(`(() => { window.asked = 0; Element.prototype.requestFullscreen = async () => void window.asked++; })()`);
  const isAlone = `!["header", "nav", "footer", ".tree"].some((each) => document.querySelector(each)?.checkVisibility()) && !document.querySelector("h1")?.checkVisibility()`;
  const seen = (what: boolean) => page.waitUntil(what ? "only the dashboard" : "the frame", `(${isAlone}) === ${what}`);
  await page.press("F11");
  await untilHash("#/dashboard/board-1:full");
  await seen(true);
  await page.click('[aria-label^="Show everything again"]');
  await untilHash("#/dashboard/board-1");
  await seen(false);
  await page.click('[aria-label^="Show only the dashboard"]');
  await seen(true);
  await page.press("F11");
  await seen(false);
  // Also while it is edited, which then goes on.
  await page.click(".toolbar button", "Edit");
  await page.press("F11");
  await seen(true);
  await page.waitUntilGone(".grid.editing");
  await page.press("Escape");
  await seen(false);
  await page.waitFor(".grid.editing");
  await page.click(".toolbar button", "Cancel");
  expect(await page.evaluate("window.asked")).toBe(0);
  await goTo("/board-1:full");
  await seen(true);
  // The button goes away when nobody moves, and comes back.
  await page.waitFor(".back.hidden");
  await page.dragFinger(card("c1"), { x: 0, y: 0 });
  await page.waitUntilGone(".back.hidden");
  await page.press("Escape");
  await page.waitFor(".tree");
});

test("dashboards are copied and organised in folders", async () => {
  await goTo("/board-1");
  await page.click(".tree summary", "More for Living room");
  await page.click(".tree [open] .menu button", "Copy");
  await page.waitFor(".tree [aria-current]", "Living room (copy)");
  await untilHash("#/dashboard/board-4");
  expect((await layoutNow("dashboard/board-4")).cards).toEqual((await layoutNow("dashboard/board-1")).cards);
  await other.call("dashboard/dashboards:calls.addFolder", { name: "Home" } as never);
  await page.waitFor(".tree", "Home");
});

test("everything can be read in dark and in light, and somebody who is no administrator cannot change anything", async () => {
  await goTo("/board-1");
  await page.waitFor(card("c3", "path.line"));
  expect(await findUnreadable(page)).toEqual([]);
  await page.click(".toolbar button", "Edit");
  await page.click(card("c1"));
  await page.waitFor(".right label", "On");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click(".toolbar button", "Cancel");
  const visitor = await home.openPage();
  await visitor.waitFor("h1", "Waiting for approval");
  await other.call(`client/${await visitor.evaluate(`localStorage.getItem("f1.name")`)}:calls.approve`, {});
  await waitForEntries(visitor, 5);
  await visitor.goTo(`${home.address}/#/dashboard/board-1`);
  await visitor.waitFor(card("c1"));
  await visitor.waitUntilGone(".toolbar button", "Edit");
  await visitor.waitUntilGone(".tree summary");
});
