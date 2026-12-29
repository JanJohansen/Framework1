import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

/** Three times the size of a home that the Explorer must still show quickly. */
const count = 3000;

let home: TestHome;
let page: Page;

beforeAll(async () => {
  home = await startTestHome();
  // One connection: objects of a connection that is replaced under the same name go offline, which is not what this measures.
  const client = await home.connectAdministrator();
  for (let number = 0; number < count; number++) {
    client.announce(`lamp-${number}`, { type: ["light@1"], name: `Lamp ${number}`, tags: { room: [`room ${number % 20}`], floor: [`${number % 4}`] } });
  }
  page = await home.openAsAdministrator();
});

afterAll(async () => {
  await home.stop();
});

/** How many objects the footer says there are. */
const shownCount = async (): Promise<number> => Number(await page.evaluate(`document.querySelector("footer")?.textContent.match(/(\\d+) objects/)?.[1] ?? 0`));

test("the first load of about 3,000 objects is shown, and the footer counts them", async () => {
  const started = performance.now();
  await page.click("nav a", "Explorer");
  while ((await shownCount()) < count) await Bun.sleep(50);
  // For whoever looks at it. How long it takes depends on what else the computer does, so nothing is demanded.
  console.log(`The first load of ${count} objects took ${((performance.now() - started) / 1000).toFixed(2)} seconds`);
});

test("typing a search shows what it finds, and only the first of many", async () => {
  // The page still works through the messages of the objects for a while after the list has stopped growing.
  await page.evaluate("new Promise((resolve) => requestIdleCallback(() => resolve()))");
  // Each step is timed from the typing until the list shows what the search gives.
  const typedAt = async (text: string, expected: (rows: string[]) => boolean) => {
    const started = performance.now();
    await page.type("input[type=search]", text);
    await page.waitUntil(`the search for “${text}”`, `(${expected.toString()})([...document.querySelectorAll(".objects li:not(.more) .name")].map((name) => name.textContent.trim()))`);
    return performance.now() - started;
  };
  const oneLamp = await typedAt("lamp 2999", (rows) => rows.length === 1 && rows[0] === "Lamp 2999");
  const manyLamps = await typedAt("lamp", (rows) => rows.length === 200);
  console.log(`A search for one lamp took ${oneLamp.toFixed(0)} ms, and one for all ${count} lamps took ${manyLamps.toFixed(0)} ms`);
  // Alone, each is about a tenth of a second. The numbers in the log are for whoever looks at them. That the list stays short is what makes it fast.
  expect(await page.evaluate(`document.querySelector("footer").textContent`)).toMatch(new RegExp(`200 of ${Math.floor(count / 100)}\\d\\d objects`));
});

test("the list shows 200 objects at a time, and a button shows the next 200", async () => {
  await page.click(".objects .more button", "Show 200 more");
  await page.waitUntil("400 rows", `document.querySelectorAll(".objects li:not(.more)").length === 400`);
});
