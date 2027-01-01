// @plugins explorer
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { light } from "@home/sdk";
import type { Page } from "@f1/browser-test";
import { openTab, startTestHome, type TestHome } from "./home.ts";

// The objects link to each other only by their tags, types and owners, the same way for any plugin. The Explorer knows nothing of
// the objects in these tests, so a tag that holds an ID is all it needs.
let home: TestHome;
let page: Page;
let other: Client;

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  other.announce("meter", { type: [light], name: "Meter" });
  other.announce("desk", { type: [light], name: "Desk lamp", tags: { device: ["test-administrator/meter"] } });
  other.announce("hub", { type: [light], name: "Hub" });
  for (let number = 1; number <= 12; number++) {
    other.announce(`lamp-${number}`, { type: [light], name: `Hub lamp ${number}`, tags: { hub: ["test-administrator/hub"] } });
  }
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
});

afterAll(async () => {
  await home.stop();
});

const choose = (name: string) => page.click(".objects button", name);
/** The links of one group, by its title, as the names of what they lead to: a fact in About, or the objects that lead to this one. */
const linksOf = (title: string): Promise<string[]> =>
  page.evaluate(
    `(() => {
      const group = [...document.querySelectorAll(".object .group, .object .facts > div")].find((item) => item.querySelector(".group-title, dt")?.textContent === ${JSON.stringify(title)});
      return group ? [...group.querySelectorAll("li:not(.more) button, dd button")].map((button) => button.textContent) : [];
    })()`,
  );

test("an object leads to the object that its tag names, and the link is in About", async () => {
  await choose("Desk lamp");
  await page.waitFor(".object h2", "Desk lamp");
  await openTab(page, "About");
  await page.waitFor(".object .facts", "Device");
  expect(await linksOf("Device")).toEqual(["Meter"]);
  // The owner is the client that announced the object, which is an object too.
  expect((await linksOf("Owner")).length).toBe(1);
});

test("the owner leads to the client object, and that lists what it owns", async () => {
  await choose("Desk lamp");
  await page.waitFor(".object h2", "Desk lamp");
  await page.click(".object .facts button", (await linksOf("Owner"))[0]);
  await openTab(page, "Links");
  await page.waitFor(".object .links", "Objects it owns");
  expect(await linksOf("Objects it owns")).toContain("Desk lamp");
  await page.goBack();
  await page.waitFor(".object h2", "Desk lamp");
  await openTab(page, "About");
});

test("the link leads to the other object, which lists the object with that tag, and the back button returns", async () => {
  await page.click(".object .facts button", "Meter");
  await page.waitFor(".object h2", "Meter");
  expect(await page.evaluate(`location.hash`)).toBe("#/explorer/test-administrator/meter:tab:about");
  await openTab(page, "Links");
  await page.waitFor(".object .links", "Objects with it in a tag");
  expect(await linksOf("Objects with it in a tag")).toEqual(["Desk lamp"]);
  await page.click(".object .links button", "Desk lamp");
  await page.waitFor(".object h2", "Desk lamp");
  await page.goBack();
  await page.waitFor(".object h2", "Meter");
  await page.waitFor(".object [aria-selected=true]", "Links");
});

test("a type leads to its type object, which lists the objects of that type", async () => {
  await choose("Desk lamp");
  await page.waitFor(".object h2", "Desk lamp");
  await openTab(page, "About");
  await page.waitFor(".object .facts", "Type");
  const typeLinks = await linksOf("Type");
  expect(typeLinks.length).toBe(1);
  await page.click(".object .facts button", typeLinks[0]);
  await openTab(page, "Links");
  await page.waitFor(".object .links", "Objects of this type");
  const ofThisType = await linksOf("Objects of this type");
  expect(ofThisType).toContain("Desk lamp");
});

test("a long list shows the first ten, and a button shows them all in the list", async () => {
  await choose("Hub");
  await page.waitFor(".object h2", "Hub");
  await page.waitFor(".object .links", "Show all 12 in the list");
  expect((await linksOf("Objects with it in a tag")).length).toBe(10);
  await page.click(".object .group button", "Show all 12 in the list");
  await page.waitFor("aside.left .limited", "Only the 12 of “Objects with it in a tag”");
  expect(await page.evaluate(`document.querySelectorAll(".objects li:not(.more)").length`)).toBe(12);
  expect(await page.evaluate(`document.querySelector(".objects").textContent.includes("Meter")`)).toBe(false);
});

test("the list goes back to all objects with the button above it", async () => {
  await page.click("aside.left .limited button", "Show all objects");
  await page.waitUntil("all objects again", `!document.querySelector("aside.left .limited") && document.querySelectorAll(".objects li:not(.more)").length > 12`);
});
