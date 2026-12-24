import { afterAll, beforeAll, expect, test } from "bun:test";
import { light, type Client } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { openPanelPart, startTestHome, type TestHome } from "./home.ts";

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
  await page.waitFor("main tbody", "Desk lamp");
});

afterAll(async () => {
  await home.stop();
});

const choose = (name: string) => page.click("main tbody button", name);
/** The links of one group, by its title, as the names of what they lead to. */
const linksOf = (title: string): Promise<string[]> =>
  page.evaluate(
    `(() => {
      const group = [...document.querySelectorAll("aside.right .group")].find((item) => item.querySelector(".group-title")?.textContent === ${JSON.stringify(title)});
      return group ? [...group.querySelectorAll("li button")].map((button) => button.textContent) : [];
    })()`,
  );

test("an object leads to the object that its tag names, and the panel shows the link under the tag", async () => {
  await choose("Desk lamp");
  await page.waitFor("aside.right h2", "Desk lamp");
  await page.waitFor("aside.right .links", "Tag device");
  expect(await linksOf("Tag device")).toEqual(["Meter"]);
  // The owner is the client that announced the object, which is an object too.
  expect((await linksOf("Owner")).length).toBe(1);
});

test("the owner leads to the client object, and that lists what it owns", async () => {
  await choose("Desk lamp");
  await page.waitFor("aside.right h2", "Desk lamp");
  await openPanelPart(page, "Details");
  await page.click("aside.right .links button", (await linksOf("Owner"))[0]);
  await page.waitFor("aside.right .links", "Objects it owns");
  expect(await linksOf("Objects it owns")).toContain("Desk lamp");
  await page.goBack();
  await page.waitFor("aside.right h2", "Desk lamp");
});

test("the link leads to the other object, which lists the object with that tag, and the back button returns", async () => {
  await openPanelPart(page, "Details");
  await page.click("aside.right .links button", "Meter");
  await page.waitFor("aside.right h2", "Meter");
  expect(await page.evaluate(`location.hash`)).toBe("#/explorer/test-administrator/meter");
  await page.waitFor("aside.right .links", "Objects with it in a tag");
  expect(await linksOf("Objects with it in a tag")).toEqual(["Desk lamp"]);
  await openPanelPart(page, "Details");
  await page.click("aside.right .links button", "Desk lamp");
  await page.waitFor("aside.right h2", "Desk lamp");
  await page.goBack();
  await page.waitFor("aside.right h2", "Meter");
});

test("a type leads to its type object, which lists the objects of that type", async () => {
  await choose("Desk lamp");
  await page.waitFor("aside.right h2", "Desk lamp");
  await page.waitFor("aside.right .links", "Type");
  const typeLinks = await linksOf("Type");
  expect(typeLinks.length).toBe(1);
  await openPanelPart(page, "Details");
  await page.click("aside.right .links button", typeLinks[0]);
  await page.waitFor("aside.right .links", "Objects of this type");
  const ofThisType = await linksOf("Objects of this type");
  expect(ofThisType).toContain("Desk lamp");
});

test("a long list shows the first ten, and a button shows them all in the table", async () => {
  await choose("Hub");
  await page.waitFor("aside.right h2", "Hub");
  await page.waitFor("aside.right .links", "Show all 12 in the table");
  expect((await linksOf("Objects with it in a tag")).length).toBe(10);
  await openPanelPart(page, "Details");
  await page.click("aside.right .group button", "Show all 12 in the table");
  await page.waitFor("main p.listed", "Showing the 12 objects of “Objects with it in a tag”");
  expect(await page.evaluate(`document.querySelectorAll("main tbody tr").length`)).toBe(12);
  expect(await page.evaluate(`document.querySelector("main tbody").textContent.includes("Meter")`)).toBe(false);
});

test("the table goes back to all objects with the button above it", async () => {
  await page.click("main p.listed button", "Show all objects");
  await page.waitUntil("all objects again", `!document.querySelector("main p.listed") && document.querySelectorAll("main tbody tr").length > 12`);
});
