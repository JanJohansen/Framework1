// @plugins history
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { defineType, type Client, type LiveObject } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { settle, startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

// Saved views of history: saving what is seen in Browse, opening it again, changing it, and organising the views in folders.
let home: TestHome;
let page: Page;
let other: Client;

const minute = 60_000;
const state = (name: string, valueType: unknown) => ({ portType: "state", valueType, name, recording: true });

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  const now = Date.now();
  const pump = other.announce("pump", {
    name: "Heat pump",
    type: [defineType({ name: "test-administrator.pump@1", outputs: {} })],
    definition: { outputs: { temperature: state("Temperature", { type: "number@1", unit: "°C" }), running: state("Running", "boolean@1") } },
    outputs: { temperature: { value: 20, ts: now - 50 * minute }, running: { value: true, ts: now - 50 * minute } },
  } as never);
  await settle(other);
  pump.patch({ outputs: { temperature: { value: 24, ts: now - 30 * minute } } });
  page = await home.openAsAdministrator();
  // A page that has just come opens its first entry, which would replace an address that is given before that.
  await waitForEntries(page, 6);
});
afterAll(() => home.stop());
beforeEach(() => page.resize(1280, 900));

async function goTo(path: string) {
  await page.goTo(`${home.address}/#/history${path}`);
  await page.reload();
}
const hash = (): Promise<string> => page.evaluate("decodeURIComponent(location.hash)");
const untilHash = (wanted: string) => page.waitUntil(`the address ${wanted}`, `decodeURIComponent(location.hash) === ${JSON.stringify(wanted)}`);
const viewNow = async (id: string) => ((await other.get(id)) as LiveObject).outputs.view!.value as { shown: { output: string }[]; period: { length: number; to?: number } };
const pressed = (text: string) => page.waitFor('.controls [aria-pressed="true"]', text);
/** From the menu of something in the tree. */
async function choose(name: string, what: string) {
  await page.click(".tree summary", `More for ${name}`);
  await page.click(".tree [open] .menu button", what);
}
async function write(label: string, name: string) {
  await page.type(`[aria-label="${label}"]`, name);
  await page.press("Enter");
}
/** The names in the tree in their order, with one dash for each folder around them. */
const untilNames = (...wanted: string[]) =>
  page.waitUntil(`the tree to be ${wanted.join(", ")}`, `JSON.stringify([...document.querySelectorAll(".tree .text")].map((text) => { let depth = -1; for (let list = text.closest("ul"); list; list = list.parentElement.closest("ul")) depth++; return "-".repeat(depth) + text.textContent; })) === ${JSON.stringify(JSON.stringify(wanted))}`);

test("what is seen is saved with a name, and shows the latest time unless one chooses otherwise", async () => {
  await goTo("");
  await page.waitFor(".tree", "There are no views yet");
  expect(await page.evaluate(`[...document.querySelectorAll('[aria-label="What is listed"] [role=tab]')].map((tab) => tab.textContent.trim())`)).toEqual(["Views", "Build"]);
  await page.click("main button", "Build a view");
  await page.waitFor("main", "Choose what to look at");
  await untilHash("#/history/browse:list=build");
  await page.click(".picker button", "Heat pump");
  await page.click(".picker label", "Temperature");
  await page.click(".controls button", "Hour");
  await page.click(".controls button", "Save view");
  await page.waitFor("form.card", "The last hour");
  // The one that is not chosen looks like it.
  expect(await page.evaluate(`[...document.querySelectorAll("form.card input[type=radio]")].map((choice) => getComputedStyle(choice, "::before").backgroundColor + getComputedStyle(choice, "::before").backgroundImage.slice(0, 6))`)).toEqual(["rgba(0, 0, 0, 0)radial", expect.not.stringContaining("122, 165, 255")]);
  await page.type("form.card input[type=text]", "Warmth");
  await page.click("form.card button", "Save");
  await page.waitFor(".bar h2", "Warmth");
  await untilHash("#/history/browse:view=history/view-1");
  await untilNames("Warmth");
  expect(await viewNow("history/view-1")).toEqual({ shown: [{ object: "test-administrator/pump", output: "temperature" }], period: { length: 60 * minute } } as never);
});

test("a view is opened from the list and with its address, and the back button leaves it", async () => {
  await goTo("");
  await page.waitFor("main", "Open one of the views");
  await page.click(".tree .name", "Warmth");
  await page.waitFor(".outputs", "Temperature");
  await pressed("Hour");
  await page.goBack();
  await page.waitFor("main", "Open one of the views");
  await goTo("/browse:view=history/view-1");
  await page.waitFor(".drawn path.line");
  await page.waitFor(".tree [aria-current]", "Warmth");
  await page.waitUntilGone(".bar", "Differs");
});

test("looking at something else does not change the view, and one can go back, save it or save a new one", async () => {
  await goTo("/browse:view=history/view-1");
  await page.click(".controls button", "Week");
  await page.waitFor(".bar", "Differs from what is saved");
  await untilHash("#/history/browse:view=history/view-1:changed=yes:show=test-administrator/pump.temperature:last=week");
  // The address leads to what is seen.
  await page.reload();
  await page.waitFor(".bar", "Differs from what is saved");
  await pressed("Week");
  // Going back by hand is the same as never having left.
  await page.click(".controls button", "Hour");
  await page.waitUntilGone(".bar", "Differs");
  await page.click(".controls button", "Week");
  await page.click(".bar button", "Go back");
  await pressed("Hour");
  await untilHash("#/history/browse:view=history/view-1");
  // Another output, from the other tab.
  await page.click("[role=tab]", "Build");
  await page.click(".picker button", "Heat pump");
  await page.click(".picker label", "Running");
  await page.waitFor(".bar", "Differs from what is saved");
  expect((await viewNow("history/view-1")).shown).toHaveLength(1);
  await page.click(".bar button", "Save");
  await page.waitUntilGone(".bar", "Differs");
  await page.waitFor(".outputs", "Running");
  expect((await viewNow("history/view-1")).shown.map(({ output }) => output)).toEqual(["temperature", "running"]);
  await page.click(".controls button", "Day");
  await page.click(".bar button", "Save as new");
  await page.type("form.card input[type=text]", "Whole day");
  await page.click("form.card button", "Save");
  await page.waitFor(".bar h2", "Whole day");
  await untilHash("#/history/browse:view=history/view-2");
  expect((await viewNow("history/view-1")).period).toEqual({ length: 60 * minute });
});

test("a certain time is only saved when one says so", async () => {
  await goTo("/browse:view=history/view-1");
  await page.waitFor(".bar h2", "Warmth");
  await page.click('.controls [aria-label="Back"]');
  await page.click(".bar button", "Save");
  await page.waitFor("form.card legend", "It always shows");
  expect(await page.evaluate(`document.querySelector("form.card input:checked").value`)).toBe("last");
  await page.click("form.card label", "20");
  await page.click("form.card button", "Save");
  await page.waitUntilGone(".bar", "Differs");
  expect((await viewNow("history/view-1")).period.to).toBeNumber();
  await page.click(".controls button", "Now");
  await page.click(".bar button", "Save");
  await page.waitUntilGone(".bar", "Differs");
  expect((await viewNow("history/view-1")).period).toEqual({ length: 60 * minute });
});

test("New view begins with nothing chosen", async () => {
  await goTo("/browse:view=history/view-1:list=build");
  await page.click("button", "New view");
  await page.waitFor("main", "Choose what to look at");
  await untilHash("#/history/browse:list=build");
});

test("views are organised in folders, renamed and found", async () => {
  await goTo("/browse:list=saved");
  await untilNames("Warmth", "Whole day");
  await page.click(".tree .new button", "New folder");
  await write("Name of the new folder", "Kitchen");
  await untilNames("Warmth", "Whole day", "Kitchen");
  await choose("Whole day", "Move down");
  await untilNames("Warmth", "Kitchen", "-Whole day");
  await choose("Whole day", "Rename");
  await write("New name of Whole day", "All day");
  await untilNames("Warmth", "Kitchen", "-All day");
  await page.type('[aria-label="Search views"]', "all");
  await untilNames("Kitchen", "-All day");
  await page.type('[aria-label="Search views"]', " ");
  // A new one can come in the folder at once.
  await goTo("/browse:show=test-administrator/pump.running:list=saved");
  await page.click(".controls button", "Save view");
  await page.type("form.card input[type=text]", "Runs");
  await page.choose("form.card select", "Kitchen");
  await page.click("form.card button", "Save");
  await untilNames("Warmth", "Kitchen", "-All day", "-Runs");
  await choose("Kitchen", "Remove the folder");
  await untilNames("Warmth", "All day", "Runs");
});

test("removing the open view leaves what one sees, and the address of one that is gone says so", async () => {
  await page.click(".tree .name", "Runs");
  await page.waitFor(".bar h2", "Runs");
  await choose("Runs", "Remove");
  await page.click(".tree .asking button", "Remove it");
  await untilNames("Warmth", "All day");
  await page.waitFor(".outputs", "Running");
  await untilHash("#/history/browse:show=test-administrator/pump.running");
  await goTo("/browse:view=history/view-3");
  await page.waitFor(".bar", "does not exist any more");
  await page.click(".tree .name", "Warmth");
  await page.waitFor(".bar h2", "Warmth");
});

test("an output that is gone does not keep the rest of a view from being shown", async () => {
  await other.call("history/view-1:calls.save", { view: { shown: [{ object: "hue/nowhere", output: "on" }, { object: "test-administrator/pump", output: "temperature" }], period: { length: 60 * minute } } });
  await goTo("/browse:view=history/view-1");
  await page.waitFor(".outputs", "hue/nowhere");
  await page.waitFor(".drawn path.line");
});

test("a browser that is no administrator saves views too", async () => {
  const visitor = await home.openPage();
  await visitor.waitFor("h1", "Waiting for approval");
  await other.call(`client/${await visitor.evaluate(`localStorage.getItem("f1.name")`)}:calls.approve`, {});
  await waitForEntries(visitor, 5);
  await visitor.goTo(`${home.address}/#/history/browse:show=test-administrator/pump.running`);
  await visitor.click(".controls button", "Save view");
  await visitor.type("form.card input[type=text]", "Of a visitor");
  await visitor.click("form.card button", "Save");
  await visitor.waitFor(".bar h2", "Of a visitor");
  await visitor.waitFor(".tree", "Of a visitor");
});

test("on a phone nothing sticks out, everything can be read and hit, and a view that is opened is seen", async () => {
  await page.resize(390, 844);
  const usable = async () => {
    expect(await page.evaluate("document.documentElement.scrollWidth - innerWidth")).toBe(0);
    expect(await findTooSmall(page)).toEqual([]);
    expect(await findUnreadable(page)).toEqual([]);
  };
  await goTo("/browse:list=saved");
  await page.waitFor(".tree .name", "Warmth");
  await usable();
  await page.click(".tree .name", "Warmth");
  await page.waitUntilGone(".tree");
  await page.waitFor(".bar h2", "Warmth");
  await page.click(".controls button", "Week");
  await page.waitFor(".bar", "Differs");
  await usable();
  await page.click(".bar button", "Save as new");
  await page.waitFor("form.card");
  await usable();
  expect(await hash()).toContain("changed=yes");
});
