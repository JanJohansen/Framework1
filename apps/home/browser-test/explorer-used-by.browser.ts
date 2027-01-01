// @plugins explorer
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client, Subscription } from "@f1/sdk";
import { light, switchable } from "@home/sdk";
import type { Page } from "@f1/browser-test";
import { openTab, startTestHome, type TestHome } from "./home.ts";

// A client that subscribes to an object is one of its subscribers, and the Explorer lists them under "Subscribers" in the tab "Links" of the object. The
// page marks its own client as "This browser", and lists no parts for it, since its panel subscribes to the whole object too.
// What a client asks for is not listed here.
let home: TestHome;
let page: Page;
let owner: Client;
let watcher: Client;
let watching: Subscription<unknown>;

beforeAll(async () => {
  home = await startTestHome();
  owner = await home.connectAdministrator();
  owner.announce("desk", { type: [light, switchable], name: "Desk lamp", onInput: { on: () => {} } });
  watcher = await home.connectAdministrator("watcher");
  watching = watcher.subscribe("test-administrator/desk");
  await watching.ready;
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
});

afterAll(async () => {
  watching.cancel();
  await home.stop();
});

test("the panel lists the client that subscribes to the object, and marks this browser", async () => {
  await page.click(".objects button", "Desk lamp");
  await page.waitFor(".object h2", "Desk lamp");
  // It costs something at every client, so it is asked for only when it is seen.
  expect(await page.evaluate(`document.querySelector(".object .used-by")`)).toBeNull();
  await openTab(page, "Links");
  await page.waitFor(".object .used-by", "client/watcher");
  await page.waitFor(".object .used-by", "This browser");
  expect(await page.evaluate(`document.querySelector(".object .used-by").textContent`)).toContain("subscribes to everything");
});

test("a client that stops subscribing is no longer listed, and this browser stays, without any parts", async () => {
  watching.cancel();
  await page.waitUntil(
    "the watcher is no longer listed in Used by",
    `![...document.querySelectorAll(".object .used-by .port")].some((item) => item.textContent.includes("client/watcher"))`,
  );
  const usedBy = await page.evaluate(`document.querySelector(".object .used-by").textContent`);
  expect(usedBy).toContain("This browser");
  expect(usedBy).not.toContain("subscribes");
});
