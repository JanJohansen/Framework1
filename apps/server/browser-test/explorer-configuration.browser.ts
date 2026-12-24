import { afterAll, beforeAll, expect, test } from "bun:test";
import { light, type Client } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { openPanelPart, startTestHome, type TestHome } from "./home.ts";

// The panel of an object shows its configuration with a control for each field. The administrator changes it there, and a value that
// does not fit its type is refused next to its field, without being sent. A secret text shows only that it is set.
let home: TestHome;
let page: Page;
let owner: Client;

beforeAll(async () => {
  home = await startTestHome();
  owner = await home.connectAdministrator();
  owner.announce("desk", { type: [light], name: "Desk lamp" });
  await owner.patch("test-administrator/desk", {
    definition: {
      config: {
        transition: { valueType: { type: "number@1", max: 10, unit: "s" }, description: "Seconds to fade", default: 1 },
        enabled: { valueType: "boolean@1", description: "Whether it fades at all" },
        token: { valueType: "string@1", secret: true, description: "The access token" },
      },
    },
  });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
  await page.click(".objects button", "Desk lamp");
  await openPanelPart(page, "Configuration");
});

afterAll(async () => {
  await home.stop();
});

/** Types a value into a field of the configuration, the way a user does: the field gets the value, and the events of typing it and leaving the field. */
function typeInto(field: string, value: string) {
  return page.evaluate(
    `(() => { const element = document.querySelector('#config-${field}'); element.value = ${JSON.stringify(value)}; for (const type of ['input', 'change']) element.dispatchEvent(new Event(type, { bubbles: true })); })()`,
  );
}

test("the administrator sees a control for each field, with its default, and a secret that says nothing is set", async () => {
  expect(await page.evaluate(`document.querySelector('#config-transition').value`)).toBe("1");
  expect(await page.evaluate(`document.querySelector('#config-enabled').role`)).toBe("switch");
  expect(await page.evaluate(`document.querySelector('#config-token').placeholder`)).toBe("not set");
  // The description is there for whoever points at the name.
  await page.waitFor(".object [role=tooltip]", "Seconds to fade");
});

test("a value that does not fit its type is refused next to its field, and is not sent", async () => {
  await typeInto("transition", "99");
  await page.click("button", "Save configuration");
  await page.waitFor(".object", "above the highest value");
  expect(await owner.get("test-administrator/desk:config")).toMatchObject({ transition: 1 });
  // The value stays where the user put it, so that it can be corrected.
  expect(await page.evaluate(`document.querySelector('#config-transition').value`)).toBe("99");
});

test("a valid value is saved as one change, and the control then shows what the owner has", async () => {
  await typeInto("transition", "3");
  await page.click("button", "Save configuration");
  await page.waitUntil("the saved value is shown", `document.querySelector('#config-transition').value === '3'`);
  expect(await owner.get("test-administrator/desk:config")).toMatchObject({ transition: 3 });
});

test("a secret is saved, shows that it is set, and its value is never shown", async () => {
  await typeInto("token", "a-secret-value");
  await page.click("button", "Save configuration");
  await page.waitUntil("the secret is shown as set", `document.querySelector('#config-token').placeholder === 'set, type to change'`);
  expect(await page.evaluate(`document.body.innerText.includes("a-secret-value")`)).toBe(false);
  expect(await owner.get("test-administrator/desk:config")).toMatchObject({ token: { set: true } });
});

test("an administrator adds a user tag, which is shown apart from the owner's tags and found by the search, and removes it again", async () => {
  await openPanelPart(page, "User tags");
  await page.type('input[aria-label="Tag name"]', "zone");
  await page.type('input[aria-label="Tag value"]', "upstairs");
  await page.click("button", "Add user tag");
  await page.waitFor('.object [aria-label="User tags"]', "upstairs");
  expect(await owner.get("test-administrator/desk:userTags")).toEqual({ zone: ["upstairs"] });
  await page.type("input[type=search]", "upstairs");
  await page.waitFor(".objects", "Desk lamp");
  await page.click(".object button", "Remove zone upstairs");
  await page.waitUntilGone('.object [aria-label="User tags"] .user-tag', "upstairs");
  let removed = false;
  try {
    await owner.get("test-administrator/desk:userTags");
  } catch {
    removed = true;
  }
  expect(removed).toBe(true);
});
