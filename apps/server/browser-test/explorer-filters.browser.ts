import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

let home: TestHome;
let page: Page;

beforeAll(async () => {
  home = await startTestHome();
  const client = await home.connectAdministrator();
  client.announce("desk", { type: ["light@1"], name: "Desk lamp", tags: { room: ["study"], floor: ["1"] } });
  client.announce("hall", { type: ["light@1"], name: "Hall lamp", tags: { room: ["hall"], floor: ["1"] } });
  client.announce("fan", { type: ["switchable@1"], name: "Kitchen fan", tags: { room: ["kitchen"], floor: ["0"] } });
  // Each has a device of its own, so that the tag `device` has as many values as there are objects and gets no group.
  for (let number = 0; number < 30; number++) client.announce(`entity-${number}`, { type: ["light@1"], name: `Entity ${number}`, tags: { device: [`device-${number}`], room: ["attic"] } });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor("main tbody", "Desk lamp");
});

afterAll(async () => {
  await home.stop();
});

/** The footer as it is shown. */
const footer = (): Promise<string> => page.evaluate(`document.querySelector("footer").textContent.replace(/\\s+/g, " ").trim()`);
/** The title of each group of the left panel. A group is a closed details, whose summary starts with its title. */
const groups = (): Promise<string[]> => page.evaluate(`[...document.querySelectorAll("aside.left details.group")].map((group) => group.querySelector("summary").childNodes[0].textContent.trim())`);
/** The values of a group, as "label count", as they are on the screen. */
const valuesOf = (title: string): Promise<string[]> =>
  page.evaluate(
    `[...[...document.querySelectorAll("aside.left details.group")].find((group) => group.querySelector("summary").childNodes[0].textContent.trim() === ${JSON.stringify(title)}).querySelectorAll("label")].map((value) => value.querySelector(".label").textContent.trim() + " " + value.querySelector(".count").textContent.trim())`,
  );
/** Leaves no value chosen, so that a test starts from the same filters whatever the test before it did. */
const clearChosen = () => page.evaluate(`document.querySelectorAll("aside.left input:checked").forEach((input) => input.click())`);
/** Chooses a value in the left panel, or leaves it when it is chosen, by its exact label. */
const choose = (label: string) =>
  page.evaluate(`[...document.querySelectorAll("aside.left label")].find((value) => value.querySelector(".label").textContent.trim() === ${JSON.stringify(label)}).querySelector("input").click()`);
/** Waits until the table shows exactly these names. */
const waitForListed = (names: string[]) => page.waitUntil(`the table shows ${names.join(", ")}`, `JSON.stringify([...document.querySelectorAll("main tbody tr .name")].map((name) => name.textContent.trim())) === ${JSON.stringify(JSON.stringify(names))}`);

test("the left panel has a group for the owner, the type and each tag with few values, and not for the device", async () => {
  const titles = await groups();
  expect(titles).toEqual(expect.arrayContaining(["Owner", "Type", "room", "floor"]));
  expect(titles).not.toContain("device");
});

test("each value shows how many objects there would be with it", async () => {
  expect(await valuesOf("floor")).toEqual(["0 1", "1 2"]);
});

test("choosing a value shows the objects that have it, and choosing it again shows all", async () => {
  await choose("study");
  await waitForListed(["Desk lamp"]);
  expect(await footer()).toContain(" of ");
  await choose("study");
  await page.waitFor("main tbody", "Hall lamp");
  expect(await footer()).not.toContain(" of ");
});

test("values in one group are alternatives, and the groups must all fit", async () => {
  // The floor 0 is the kitchen only, so it gives nothing with the study, and is hidden.
  await choose("study");
  expect(await valuesOf("floor")).toEqual(["1 1"]);
  await choose("hall");
  await waitForListed(["Desk lamp", "Hall lamp"]);
  expect(await valuesOf("floor")).toEqual(["1 2"]);
  await page.click("header button", "Clear filters");
  await page.waitFor("main tbody", "Kitchen fan");
  await choose("kitchen");
  await waitForListed(["Kitchen fan"]);
  // The lamps have floor 1, which the kitchen does not have, so it is hidden now.
  expect(await valuesOf("floor")).toEqual(["0 1"]);
  await page.click("header button", "Clear filters");
  await page.waitFor("main tbody", "Hall lamp");
});

test("a value that gives nothing with the other groups and the search is hidden, except one that is chosen", async () => {
  await page.type("input[type=search]", "desk");
  await waitForListed(["Desk lamp"]);
  expect(await valuesOf("room")).toEqual(["study 1"]);
  await page.click("header button", "Clear filters");
  await page.waitFor("main tbody", "Hall lamp");
});

test("the search needs every word, and is shown at once; the clear button clears it", async () => {
  await page.type("input[type=search]", "kitchen fan");
  await waitForListed(["Kitchen fan"]);
  await page.type("input[type=search]", "kitchen fan lamp");
  await page.waitFor("main p", "No object matches");
  await page.click("header button", "Clear filters");
  await page.waitFor("main tbody", "Hall lamp");
  expect(await page.evaluate(`document.querySelector("input[type=search]").value`)).toBe("");
});

test("the filters start empty each time the view is opened", async () => {
  await clearChosen();
  await choose("study");
  await waitForListed(["Desk lamp"]);
  await page.click("nav a", "Admin");
  await page.click("nav a", "Explorer");
  await page.waitFor("main tbody", "Hall lamp");
  expect(await page.evaluate(`document.querySelectorAll("aside.left input:checked").length + document.querySelector("input[type=search]").value.length`)).toBe(0);
});

test("each group starts closed, and a closed group says how many of its values are chosen", async () => {
  expect(await page.evaluate(`[...document.querySelectorAll("aside.left details.group")].some((group) => group.open)`)).toBe(false);
  await clearChosen();
  await choose("study");
  await page.waitFor("aside.left details.group .chosen", "1 chosen");
  expect(await page.evaluate(`document.querySelector("aside.left details.group .chosen").closest("details").open`)).toBe(false);
  await choose("study");
});

test("a value is chosen with the keyboard, as with the mouse", async () => {
  await page.evaluate(`[...document.querySelectorAll("aside.left details.group")].forEach((group) => (group.open = true))`);
  await page.evaluate(`[...document.querySelectorAll("aside.left label")].find((value) => value.querySelector(".label").textContent.trim() === "study").querySelector("input").focus()`);
  await page.press("Space");
  await waitForListed(["Desk lamp"]);
  await page.press("Space");
  await page.waitFor("main tbody", "Hall lamp");
});

test("clicking anywhere on a row of the table selects the object, not only its name", async () => {
  await page.evaluate(`[...document.querySelectorAll("main tbody tr")].find((row) => row.querySelector(".name").textContent.trim() === "Desk lamp").querySelector(".types").click()`);
  await page.waitFor("aside.right h2", "Desk lamp");
});
