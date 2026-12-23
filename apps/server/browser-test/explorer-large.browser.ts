import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

/** About the size of a home that the Explorer must still show quickly. */
const count = 1000;

let home: TestHome;
let page: Page;

beforeAll(async () => {
  home = await startTestHome();
  // One connection: objects of a connection that is replaced under the same name go offline, which is not what this measures.
  const client: Client = await home.connectAdministrator();
  for (let number = 0; number < count; number++) {
    client.announce(`lamp-${number}`, { type: ["light@1"], name: `Lamp ${number}`, tags: { room: [`room ${number % 20}`] } });
  }
  page = await home.openAsAdministrator();
});

afterAll(async () => {
  await home.stop();
});

test("the first load of about 1,000 objects is shown within a few seconds, and the footer counts them", async () => {
  const started = performance.now();
  await page.click("nav a", "Explorer");
  await page.waitUntil("1,000 objects in the table", `(document.querySelector("footer")?.textContent.match(/(\\d+) objects/)?.[1] ?? 0) >= ${count} && document.querySelectorAll("main tbody tr").length >= ${count}`);
  const seconds = (performance.now() - started) / 1000;
  console.log(`The first load of ${count} objects took ${seconds.toFixed(2)} seconds`);
  expect(seconds).toBeLessThan(10);
  expect(await page.evaluate(`document.querySelectorAll("main tbody tr").length`)).toBeGreaterThanOrEqual(count);
});
