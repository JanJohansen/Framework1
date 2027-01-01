// @plugins flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { startFlowHome, type FlowHome } from "./flow-home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

// The panel on the left of the flow editor: a tree of flows that the user organises, and the blocks and objects that can be put in one.
let flows: FlowHome;

beforeAll(async () => {
  flows = await startFlowHome();
  await flows.wall.announce("oven", { type: ["oven@1", "device@1"], name: "Oven", tags: { room: ["Kitchen"] }, definition: { outputs: { on: { portType: "state", valueType: "boolean@1" } } } } as never);
});

afterAll(async () => {
  await flows.home.stop();
});

/** The names in the tree in their order, with one dash for each folder around them. */
const names = (): Promise<string[]> =>
  flows.page.evaluate(`[...document.querySelectorAll(".left-panel .tree .text")].map((text) => { let depth = -1; for (let list = text.closest("ul"); list; list = list.parentElement.closest("ul")) depth++; return "-".repeat(depth) + text.textContent; })`);
const untilNames = (...wanted: string[]) =>
  flows.page.waitUntil(`the tree to be ${wanted.join(", ")}`, `JSON.stringify([...document.querySelectorAll(".left-panel .tree .text")].map((text) => { let depth = -1; for (let list = text.closest("ul"); list; list = list.parentElement.closest("ul")) depth++; return "-".repeat(depth) + text.textContent; })) === ${JSON.stringify(JSON.stringify(wanted))}`);
async function choose(name: string, what: string) {
  await flows.page.click(".tree summary", `More for ${name}`);
  await flows.page.click(".tree [open] .menu button", what);
}
async function write(label: string, name: string) {
  await flows.page.type(`[aria-label="${label}"]`, name);
  await flows.page.press("Enter");
}

test("folders are made in folders, and flows in them", async () => {
  const { page, create } = flows;
  await create("Other");
  await page.click(".tree .new button", "New folder");
  await write("Name of the new folder", "Home");
  await untilNames("Other", "Home");
  await choose("Home", "New folder");
  await write("Name of the new folder", "Office");
  await untilNames("Other", "Home", "-Office");
  for (const [place, name] of ["Lights", "Heating"].entries()) {
    await choose("Office", "New flow");
    await write("Name of the new flow", name);
    await untilNames("Other", "Home", "-Office", ...["--Lights", "--Heating"].slice(0, place + 1));
    await page.waitFor("header", name);
  }
  expect(await page.evaluate("location.hash")).toBe("#/flow/heating");
  expect(await page.evaluate(`document.querySelector(".tree [aria-current]").textContent.trim()`)).toContain("Heating");
});

test("flows and folders are moved by dragging them, and step by step from their menus", async () => {
  const { page } = flows;
  // The browser gives a test no way to drag with the mouse from one element to another, so the page is told that it has happened.
  const drag = (name: string, to: string, part: number) =>
    page.evaluate(`(async () => {
      const row = (name) => [...document.querySelectorAll(".left-panel .row")].find((row) => row.querySelector(".text").textContent === name);
      const [from, to] = [row(${JSON.stringify(name)}), row(${JSON.stringify(to)})];
      const { left, top, height } = to.getBoundingClientRect();
      const tell = (at, type) => at.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: new DataTransfer(), clientX: left + 5, clientY: top + height * ${part} }));
      tell(from, "dragstart");
      const isRefused = tell(to, "dragover");
      await new Promise(requestAnimationFrame);
      const mark = ["above", "below", "inside"].find((side) => to.classList.contains(side));
      if (!isRefused) tell(to, "drop");
      tell(from, "dragend");
      return mark ?? "nothing";
    })()`);
  expect(await drag("Other", "Office", 0.5)).toBe("inside");
  await untilNames("Home", "-Office", "--Lights", "--Heating", "--Other");
  expect(await drag("Heating", "Lights", 0.1)).toBe("above");
  await untilNames("Home", "-Office", "--Heating", "--Lights", "--Other");
  expect(await drag("Home", "Office", 0.5)).toBe("nothing");
  await choose("Heating", "Move down");
  await untilNames("Home", "-Office", "--Lights", "--Heating", "--Other");
  await choose("Office", "Move up");
  await untilNames("Office", "-Lights", "-Heating", "-Other", "Home");
  await choose("Office", "Move down");
  await untilNames("Home", "-Office", "--Lights", "--Heating", "--Other");
});

test("a search shows what is found with the folders around it, and a folder is closed and opened, which the browser remembers", async () => {
  const { page } = flows;
  await page.type(".left-panel input[type=search]", "heat");
  await untilNames("Home", "-Office", "--Heating");
  await page.type(".left-panel input[type=search]", "nowhere");
  await page.waitFor(".tree p", "None found");
  await page.type(".left-panel input[type=search]", " ");
  await untilNames("Home", "-Office", "--Lights", "--Heating", "--Other");
  await page.click(".tree .name", "Office");
  await untilNames("Home", "-Office");
  await page.reload();
  await untilNames("Home", "-Office");
  await page.click(".tree .name", "Office");
  await untilNames("Home", "-Office", "--Lights", "--Heating", "--Other");
});

test("a flow is disabled and enabled with a button in the tree, and both the tree and the editor say so", async () => {
  const { page, wall, count, add, untilDeployed } = flows;
  await page.click(".tree .name", "Lights");
  await page.waitFor("header", "Lights");
  // There is nothing to disable yet.
  expect(await count('.tree [aria-label^="Disable"]')).toBe(0);
  await add("Blocks", "Toggle");
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  await page.click("[role=tab]", "Flows");
  await page.click(".tree .icon", "Disable Lights");
  await page.waitFor(".tree .row.disabled", "Disabled");
  await page.waitFor(".toolbar .status", "disabled");
  expect(((await wall.get("flow/lights:outputs.disabled")) as { value: boolean }).value).toBe(true);
  expect(((await wall.get("flow/lights:outputs.running")) as { value: boolean }).value).toBe(false);
  await page.press("Escape");
  await page.waitFor(".details .status", "It is disabled");
  await page.click(".tree .icon", "Enable Lights");
  await page.waitFor(".tree .dot.runs");
  await page.waitUntilGone(".tree .row.disabled");
  await page.waitFor(".details .status", "It runs");
});

test("a flow and a folder are renamed, and removing a folder leaves what is in it", async () => {
  const { page } = flows;
  await choose("Heating", "Rename");
  await write("New name of Heating", "Warmth");
  await untilNames("Home", "-Office", "--Lights", "--Warmth", "--Other");
  await choose("Office", "Rename");
  await write("New name of Office", "Study");
  await untilNames("Home", "-Study", "--Lights", "--Warmth", "--Other");
  await choose("Study", "Remove the folder");
  await untilNames("Home", "-Lights", "-Warmth", "-Other");
  await choose("Warmth", "Remove");
  await page.click(".tree .asking button", "Keep it");
  // The keys of the drawing are not for what is chosen in the tree.
  await page.click(".tree .name", "Lights");
  await page.press("Delete");
  await choose("Warmth", "Remove");
  await page.click(".tree .asking button", "Remove it");
  await untilNames("Home", "-Lights", "-Other");
  expect(await names()).toHaveLength(3);
});

test("blocks are listed by category, and objects by room, type, plugin or nothing", async () => {
  const { page } = flows;
  const groups = () => page.evaluate(`[...document.querySelectorAll(".group .title")].map((title) => title.textContent)`);
  await page.click("[role=tab]", "Blocks");
  await page.waitFor(".entry", "Schedule");
  expect(await groups()).toEqual(["Logic", "Time", "Values", "Controls", "Script", "Display", "Notifications"]);
  await page.click(".group", "Time");
  await page.waitUntilGone(".entry", "Schedule");
  // Some are still expanded, so all are collapsed first.
  await page.click(".left-panel button", "Collapse all");
  await page.waitUntilGone(".entry");
  await page.click(".left-panel button", "Expand all");
  await page.waitFor(".entry", "Schedule");
  await page.waitFor(".left-panel button", "Collapse all");
  await page.click(".group", "Time");
  await page.waitUntilGone(".entry", "Schedule");
  await page.click("[role=tab]", "Objects");
  await page.waitFor(".group", "Kitchen");
  expect((await groups()).at(-1)).toBe("No room");
  await page.click(".group", "Kitchen");
  await page.waitFor(".entry", "Oven");
  await page.choose('select[aria-label="Group by"]', "Type");
  await page.waitFor(".group", "Lamp");
  await page.reload();
  await page.click("[role=tab]", "Objects");
  await page.waitFor(".group", "Lamp");
  await page.choose('select[aria-label="Group by"]', "Nothing");
  await page.waitFor(".entry", "Oven");
  expect(await groups()).toEqual([]);
  await page.choose('select[aria-label="Group by"]', "Room");
});

test("everything can be read and touched, and a phone shows the tree without a way to change it", async () => {
  const { page, count } = flows;
  for (const tab of ["Flows", "Blocks", "Objects"]) {
    await page.click("[role=tab]", tab);
    expect(await findUnreadable(page)).toEqual([]);
  }
  await page.resize(390, 800);
  await page.click("button", "Show the left panel");
  await untilNames("Home", "-Lights", "-Other");
  expect(await count("[role=tab], .tree .new, .tree summary, .tree .icon")).toBe(0);
  expect(await findTooSmall(page)).toEqual([]);
  await page.click(".tree .name", "Other");
  await page.waitFor("header", "Other");
  await page.waitUntilGone(".left-panel");
  await page.waitFor(".canvas");
});
