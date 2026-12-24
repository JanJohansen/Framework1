import { afterAll, beforeAll, expect, test } from "bun:test";
import { switchable, type Client } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

// The panel sets an input and runs a call, from controls that fit their types. Nothing is sent before a control is used, and what the
// owner answers is shown next to the control: the result of the call.
let home: TestHome;
let page: Page;
let owner: Client;

beforeAll(async () => {
  home = await startTestHome();
  owner = await home.connectAdministrator();
  owner.announce("desk", {
    type: [switchable],
    name: "Desk lamp",
    onInput: { on: () => {} },
    onCall: { greet: async ({ name, times }: { name: string; times?: number }) => `hello ${name}${times ? ` ${times} times` : ""}` },
  });
  await owner.patch("test-administrator/desk", {
    definition: {
      calls: {
        greet: {
          arguments: { name: { valueType: "string@1" }, times: { valueType: "number@1", optional: true } },
          result: "string@1",
        },
      },
    },
  });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor("main tbody", "Desk lamp");
  await page.click("main tbody button", "Desk lamp");
  await page.waitFor('aside.right [aria-label="Calls"] button', "Run greet");
});

afterAll(async () => {
  await home.stop();
});

test("a call has a field for each argument, and nothing is run while a required one is missing", async () => {
  await page.waitFor("aside.right", "Greet");
  await page.click("aside.right button", "Run greet");
  await page.waitFor("aside.right", "is required");
  expect(await page.evaluate(`document.querySelector('aside.right [role="status"]')`)).toBeNull();
});

test("a call that is run shows the result of the owner, next to it", async () => {
  await page.type("#call-greet-name", "hall");
  await page.click("aside.right button", "Run greet");
  await page.waitFor("aside.right", "Result: hello hall");
});

test("an input is set with its switch as soon as it is switched, and the owner has the value", async () => {
  await page.click("aside.right [role=switch]", "On");
  await page.waitUntil("the input is set", `document.querySelector('#input-on').getAttribute("aria-checked") === "true"`);
  expect(await owner.get("test-administrator/desk:inputs")).toMatchObject({ on: { value: true } });
});
