import { afterAll, beforeAll, expect, test } from "bun:test";
import { dimmableLight, light, switchable, type Client, type OwnedObject } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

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
  await Bun.sleep(300);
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
  expect(await page.evaluate(`document.querySelector(".object code").textContent`)).toBe("test-administrator/desk");
  expect(await panelText()).toContain("Under the window");
  expect(await panelText()).toContain("Dimmable light");
  await page.waitFor(".object", "Brightness");
  expect(await panelText()).toContain("40%");
});

test("the values are live, and change on the screen by themselves", async () => {
  desk.patch({ outputs: { brightness: { value: 70, ts: Date.now() } } });
  await page.waitFor(".object", "70%");
});

test("a value that its type describes, but that the object does not have, is dimmed and says so", async () => {
  await choose("Bare lamp");
  await page.waitFor(".object h2", "Bare lamp");
  await page.waitFor(".object", "not there right now");
  expect(await page.evaluate(`document.querySelector('.object [aria-label="Outputs"] .port.dimmed .name').textContent`)).toBe("Brightness");
});

test("a long value is shortened, and can be opened", async () => {
  await choose("Notes");
  await page.waitFor(".object h2", "Notes");
  await page.waitFor(".object li details summary", "x");
  expect(await page.evaluate(`document.querySelector(".object li details summary").textContent.length`)).toBe(121);
  expect(await page.evaluate(`document.querySelector(".object li details").open`)).toBe(false);
  await page.click(".object li details summary", "x");
  expect(await page.evaluate(`document.querySelector(".object li details").textContent.includes("x".repeat(300))`)).toBe(true);
});

test("an object that does not exist is said so, and is filled in by itself when it appears", async () => {
  await page.goTo(`${home.address}#/explorer/test-administrator/ghost`);
  await page.waitFor(".object", "There is no object with the ID “test-administrator/ghost” right now");
  const ghost = other.announce("ghost", { type: [switchable], name: "Ghost lamp", onInput: { on: () => {} } });
  await page.waitFor(".object h2", "Ghost lamp");
  // With its controls, which come from its types.
  await page.waitUntil("the switch of the lamp", `document.querySelector(".object #input-on") !== null`);
  ghost.patch({ definition: { config: { transition: { valueType: "number@1", name: "Fade" } } } });
  await page.waitFor('.object [aria-label="Configuration"]', "Fade");
});

test("the back button returns to the object before", async () => {
  await choose("Desk lamp");
  await page.waitFor(".object h2", "Desk lamp");
  await choose("Bare lamp");
  await page.waitFor(".object h2", "Bare lamp");
  await page.goBack();
  await page.waitFor(".object h2", "Desk lamp");
});

test("only the sections that change something have controls; everything else is read only, with links and Show in Architecture as buttons", async () => {
  // The configuration, the inputs, the calls and the user tags are the sections where a change is made. Nothing else has a control.
  const changing = "[aria-label='Inputs'], [aria-label='Calls'], [aria-label='Configuration'], [aria-label='User tags']";
  expect(await page.evaluate(`[...document.querySelectorAll(".object input, .object select, .object textarea")].filter((control) => !control.closest(${JSON.stringify(changing)})).length`)).toBe(0);
  // Links lead to other objects, and the others only change what is seen, so none changes anything.
  expect(await page.evaluate(`[...document.querySelectorAll(".object button")].filter((button) => !button.closest(".facts, .links, .choice, ${changing}") && !button.classList.contains("back") && !button.matches(".architecture-link, .clock")).length`)).toBe(0);
});

test("an offline object keeps its last values, dimmed, and says that they may be outdated", async () => {
  await page.waitFor(".objects li.offline", "Kiln lamp");
  await choose("Kiln lamp");
  await page.waitFor(".object h2", "Kiln lamp");
  await page.waitFor(".object .notice", "may be outdated");
});
