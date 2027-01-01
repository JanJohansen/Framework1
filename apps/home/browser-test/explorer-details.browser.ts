// @plugins explorer
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client, OwnedObject } from "@f1/sdk";
import { dimmableLight, light, switchable } from "@home/sdk";
import type { Page } from "@f1/browser-test";
import { openTab, settle, startTestHome, type TestHome } from "./home.ts";

let home: TestHome;
let page: Page;
let other: Client;
let desk: OwnedObject;

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  desk = other.announce("desk", {
    type: [dimmableLight],
    name: "Desk lamp",
    description: "Under the window",
    tags: { room: ["study"] },
    outputs: { brightness: { value: 40, ts: Date.now() } },
  });
  // Described by its type, but nothing has told F1 about it yet.
  other.announce("bare", { type: [dimmableLight], name: "Bare lamp" });
  other.announce("notes", {
    type: [light],
    name: "Notes",
    definition: { outputs: { text: { portType: "state", valueType: "string@1" } } },
    outputs: { text: { value: "x".repeat(300) } },
  });
  // Another device, which is closed, so that its objects go offline.
  const temporary = await home.connectAdministrator("kiln-device");
  temporary.announce("kiln", { type: [light], name: "Kiln lamp" });
  await settle(temporary);
  temporary.close();
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
});

afterAll(async () => {
  await home.stop();
});

const panelText = (): Promise<string> => page.evaluate(`document.querySelector(".object")?.textContent.replace(/\\s+/g, " ").trim() ?? ""`);
const choose = (name: string) => page.click(".objects button", name);

test("choosing an object in the list shows it, with its description, ID, types and values, and the address names it", async () => {
  await choose("Desk lamp");
  await page.waitFor(".object h2", "Desk lamp");
  expect(await page.evaluate(`location.hash`)).toBe("#/explorer/test-administrator/desk");
  await page.waitFor(".object", "Brightness");
  expect(await panelText()).toContain("40%");
  await openTab(page, "About");
  expect(await page.evaluate(`document.querySelector(".object code").textContent`)).toBe("test-administrator/desk");
  expect(await panelText()).toContain("Under the window");
  expect(await panelText()).toContain("dimmable-light@1");
  await openTab(page, "Control");
});

test("the values are live, and change on the screen by themselves", async () => {
  desk.patch({ outputs: { brightness: { value: 70, ts: Date.now() } } });
  await page.waitFor(".object", "70%");
});

test("a value that its type describes, but that the object does not have, is dimmed and says so", async () => {
  await choose("Bare lamp");
  await page.waitFor(".object h2", "Bare lamp");
  await page.waitFor(".object", "not there right now");
  expect(await page.evaluate(`document.querySelector('.object .port.dimmed .name').textContent`)).toBe("Brightness");
});

test("a long value is shortened, and can be opened", async () => {
  await choose("Notes");
  await page.waitFor(".object h2", "Notes");
  await page.waitFor(".object .out details summary", "x");
  expect(await page.evaluate(`document.querySelector(".object .out details summary").textContent.length`)).toBe(121);
  expect(await page.evaluate(`document.querySelector(".object .out details").open`)).toBe(false);
  await page.click(".object .out details summary", "x");
  expect(await page.evaluate(`document.querySelector(".object .out details").textContent.includes("x".repeat(300))`)).toBe(true);
});

test("an object that does not exist is said so, and is filled in by itself when it appears", async () => {
  await page.goTo(`${home.address}#/explorer/test-administrator/ghost`);
  await page.waitFor(".object", "There is no object with the ID “test-administrator/ghost” right now");
  // Its ports come a little after it, and another tab must not open until then.
  await page.evaluate(`new MutationObserver(() => { window.hasOpenedLinks ||= document.querySelector(".object .used-by") !== null; }).observe(document.querySelector(".object"), { childList: true, subtree: true })`);
  const ghost = other.announce("ghost", { type: [switchable], name: "Ghost lamp", onInput: { on: () => {} } });
  await page.waitFor(".object h2", "Ghost lamp");
  // With its controls, which come from its types.
  await page.waitUntil("the switch of the lamp", `document.querySelector(".object #input-on") !== null`);
  expect(await page.evaluate("window.hasOpenedLinks ?? false")).toBe(false);
  ghost.patch({ definition: { config: { transition: { valueType: "number@1", name: "Fade" } } } });
  await openTab(page, "Configuration");
  await page.waitFor(".object", "Fade");
  await openTab(page, "Control");
});

test("the back button returns to the object before", async () => {
  await choose("Desk lamp");
  await page.waitFor(".object h2", "Desk lamp");
  await choose("Bare lamp");
  await page.waitFor(".object h2", "Bare lamp");
  await page.goBack();
  await page.waitFor(".object h2", "Desk lamp");
});

test("nothing can be changed in the tabs that only say something, except the user tags", async () => {
  for (const tab of ["Links", "About"]) {
    await openTab(page, tab);
    await page.waitFor(`.object [role=tabpanel][aria-label=${tab}] .card`);
    expect(await page.evaluate(`[...document.querySelectorAll(".object :is(input, select, textarea)")].filter((control) => !control.closest('[aria-label="User tags"]')).length`)).toBe(0);
  }
  await openTab(page, "Control");
});

test("an offline object keeps its last values, dimmed, and says that it does not answer", async () => {
  await page.waitFor(".objects li.offline", "Kiln lamp");
  await choose("Kiln lamp");
  await page.waitFor(".object h2", "Kiln lamp");
  await page.waitFor(".object [role=alert]", "It does not answer");
});
