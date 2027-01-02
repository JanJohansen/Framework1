// @plugins explorer
import { afterAll, beforeAll, expect, test } from "bun:test";
import { defineType, type Client } from "@f1/sdk";
import { light } from "@home/sdk";
import type { Page } from "@f1/browser-test";
import { openTab, startTestHome, type TestHome } from "./home.ts";

// The panel of an object shows its configuration with a control for each field. The administrator changes it there, and a value that
// does not fit its type is refused next to its field, without being sent. A secret text shows only that it is set.
let home: TestHome;
let page: Page;
let owner: Client;
let administrator: Client;

beforeAll(async () => {
  home = await startTestHome();
  owner = await home.connectAdministrator();
  administrator = await home.connectAdministrator("another-administrator");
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
  await openTab(page, "Configuration");
});

afterAll(async () => {
  await home.stop();
});

/** Types a value into a field of the configuration, the way a user does: the field gets the value, and the events of typing it and leaving the field. */
function typeInto(field: string, value: string) {
  return page.evaluate(
    `(() => { const element = document.querySelector('[data-field=${field}] input'); element.value = ${JSON.stringify(value)}; for (const type of ['input', 'change']) element.dispatchEvent(new Event(type, { bubbles: true })); })()`,
  );
}

const saveIsDisabled = `document.querySelector(".object form button[type=submit]").disabled`;
const isSaved = () => page.evaluate(saveIsDisabled) as Promise<boolean>;

test("the administrator sees a control for each field, with its default, and a secret that says nothing is set", async () => {
  expect(await page.evaluate(`document.querySelector('[data-field=transition] input').value`)).toBe("1");
  expect(await page.evaluate(`document.querySelector('[data-field=enabled] button').role`)).toBe("switch");
  expect(await page.evaluate(`document.querySelector('[data-field=token] input').placeholder`)).toBe("not set");
  await page.waitFor("[data-field=transition] small", "Seconds to fade");
  expect(await isSaved()).toBe(true);
});

test("a value that does not fit its type is refused next to its field, and is not sent", async () => {
  await typeInto("transition", "99");
  await page.click("button", "Save configuration");
  await page.waitFor(".object", "above the highest value");
  expect(await owner.get("test-administrator/desk:config")).toMatchObject({ transition: 1 });
  expect(await isSaved()).toBe(false);
  // The value stays where the user put it, so that it can be corrected.
  expect(await page.evaluate(`document.querySelector('[data-field=transition] input').value`)).toBe("99");
});

test("a valid value is saved as one change, and the control then shows what the owner has", async () => {
  await typeInto("transition", "3");
  await page.click("button", "Save configuration");
  while (((await owner.get("test-administrator/desk:config")) as { transition: number }).transition !== 3) await Bun.sleep(5);
  await page.waitUntil("everything to be saved", saveIsDisabled);
  // Changed and changed back.
  await typeInto("transition", "4");
  await page.waitUntil("something to save", `!(${saveIsDisabled})`);
  await typeInto("transition", "3");
  await page.waitUntil("nothing to save", saveIsDisabled);
  // A number has its new value only when the field is left, and Enter saves it anyway.
  await page.type("[data-field=transition] input", "5");
  await page.waitUntil("the button to be enabled while it is typed", `!(${saveIsDisabled})`);
  await page.press("Enter");
  while (((await owner.get("test-administrator/desk:config")) as { transition: number }).transition !== 5) await Bun.sleep(5);
  await page.waitUntil("everything to be saved again", saveIsDisabled);
  expect(await page.evaluate(`document.querySelector('[data-field=transition] input').value`)).toBe("5");
});

test("a secret is saved, shows that it is set, and its value is never shown", async () => {
  await typeInto("token", "a-secret-value");
  await page.click("button", "Save configuration");
  await page.waitUntil("the secret is shown as set", `document.querySelector('[data-field=token] input').placeholder === 'set, type to change'`);
  expect(await page.evaluate(`document.body.innerText.includes("a-secret-value")`)).toBe(false);
  expect(await owner.get("test-administrator/desk:config")).toMatchObject({ token: { set: true } });
});

test("what is set can be taken away, so that the default is used again, and also a secret", async () => {
  await page.evaluate(`document.querySelector('[aria-label="Clear Transition"]').click()`);
  await page.waitUntil("the default", `document.querySelector("[data-field=transition] input").value === "1"`);
  await page.waitUntil("no button for what is not set", `document.querySelector('[aria-label="Clear Transition"]') === null`);
  await page.evaluate(`document.querySelector('[aria-label="Clear Token"]').click()`);
  await page.waitUntil("no secret is set", `document.querySelector("[data-field=token] input").placeholder === "not set"`);
  expect(await owner.get("test-administrator/desk:config")).toEqual({ transition: 1 });
  await administrator.patch("test-administrator/desk", { config: { transition: 3 } });
});

test("an administrator adds a user tag, which is shown apart from the owner's tags and found by the search, and removes it again", async () => {
  await openTab(page, "About");
  await page.type('input[aria-label="Tag name"]', "zone");
  await page.type('input[aria-label="Tag value"]', "upstairs");
  await page.click("button", "Add user tag");
  await page.waitFor('.object [aria-label="User tags"]', "upstairs");
  expect(await owner.get("test-administrator/desk:userTags")).toEqual({ zone: ["upstairs"] });
  await page.type("input[type=search]", "upstairs");
  await page.waitFor(".objects", "Desk lamp");
  await page.click(".object button", "Remove zone upstairs");
  await page.waitUntilGone('.object [aria-label="User tags"] .user-tag', "upstairs");
  await page.type("input[type=search]", "");
  let removed = false;
  try {
    await owner.get("test-administrator/desk:userTags");
  } catch {
    removed = true;
  }
  expect(removed).toBe(true);
});

test("what the owner refuses is said next to the input and next to the configuration, until it has been corrected", async () => {
  const fussy = defineType({
    name: "test-administrator.fussy@1",
    inputs: { speed: { portType: "state", valueType: { type: "number@1", min: 0, max: 10 } } },
    config: { limit: { valueType: "number@1", default: 5 } },
  });
  let limit = 5;
  owner.announce("fussy", {
    type: [fussy],
    name: "Fussy fan",
    onInput: {
      speed(speed) {
        if (speed > limit) throw new Error(`Not faster than ${limit}`);
      },
    },
    onConfig(config) {
      if (config.limit > 8) throw new Error("The motor stops at 8");
      limit = config.limit;
    },
  });
  await page.waitFor(".objects button", "Fussy fan");
  await page.click(".objects button", "Fussy fan");
  await openTab(page, "Control");
  await page.waitFor("#input-speed");
  await administrator.patch("test-administrator/fussy", { inputs: { speed: { value: 7 } } });
  await page.waitFor('.object .port [role=alert]', "Not faster than 5");
  await openTab(page, "Configuration");
  await page.waitFor("[data-field=limit]");
  await typeInto("limit", "9");
  await page.click("button", "Save configuration");
  await page.waitFor("form [role=alert]", "The motor stops at 8");
  await typeInto("limit", "8");
  await page.click("button", "Save configuration");
  await page.waitUntilGone("form [role=alert]");
  await administrator.patch("test-administrator/fussy", { inputs: { speed: { value: 7 } } });
  await openTab(page, "Control");
  await page.waitUntilGone('.object .port [role=alert]');
});

test("a guest does not have the Explorer, and it comes and goes with the role", async () => {
  const visitor = await home.openPage();
  await visitor.waitFor("h1", "Waiting for approval");
  const client = `client/${await visitor.evaluate(`localStorage.getItem("f1.name")`)}`;
  await administrator.call(`${client}:calls.approve`);
  // The page has chosen its first view.
  await visitor.waitFor("h1", "Dashboards");
  const hasTool = () => visitor.evaluate(`document.querySelector('header button[aria-label="Search objects"]') !== null`);
  await visitor.goTo(`${home.address}/#/explorer/test-administrator/desk`);
  await visitor.waitFor("main", "The role of this browser may not open Explorer");
  await visitor.waitUntilGone("nav a", "Explorer");
  expect(await hasTool()).toBe(false);

  await administrator.call(`${client}:calls.setRole`, { role: "role/developer" });
  await visitor.waitFor("nav a", "Explorer");
  await visitor.waitFor(".object", "Desk lamp");
  expect(await hasTool()).toBe(true);

  await administrator.call(`${client}:calls.setRole`, { role: "role/guest" });
  await visitor.waitFor("main", "The role of this browser may not open Explorer");
  await visitor.waitUntilGone("nav a", "Explorer");
});
