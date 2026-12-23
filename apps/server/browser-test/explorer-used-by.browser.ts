import { afterAll, beforeAll, expect, test } from "bun:test";
import { light, switchable, type Client, type Subscription } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

// A client that subscribes to an object uses it, and the Explorer shows that under "Used by" in the panel of the object. The
// page marks its own client as "This browser", since its panel subscribes to the object too.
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
  await page.waitFor("main tbody", "Desk lamp");
});

afterAll(async () => {
  watching.cancel();
  await home.stop();
});

test("the panel lists the client that subscribes to the object, and marks this browser", async () => {
  await page.click("main tbody button", "Desk lamp");
  await page.waitFor("aside.right h2", "Desk lamp");
  await page.waitFor("aside.right .used-by", "client/watcher");
  await page.waitFor("aside.right .used-by", "This browser");
  expect(await page.evaluate(`document.querySelector("aside.right .used-by").textContent`)).toContain("everything");
});

test("a client that has asked the object for an input is listed with the input and the time", async () => {
  await watcher.patch("test-administrator/desk", { inputs: { on: { value: true } } });
  await page.waitFor("aside.right .used-by", "asked for input on");
  expect(await page.evaluate(`document.querySelector("aside.right .used-by").textContent`)).toContain("client/watcher");
});

test("a client that stops subscribing is no longer listed as subscribing, but its request stays", async () => {
  watching.cancel();
  // The watcher's line stays, since it asked for the input, but it no longer subscribes. This browser still does.
  await page.waitUntil(
    "watcher no longer subscribes in Used by",
    `![...document.querySelectorAll("aside.right .used-by li")].some((item) => item.textContent.includes("client/watcher") && item.textContent.includes("subscribes"))`,
  );
  expect(await page.evaluate(`document.querySelector("aside.right .used-by").textContent`)).toContain("This browser");
});
