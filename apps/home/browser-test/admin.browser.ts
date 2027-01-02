// @plugins admin, home-assistant, flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { writePlugin } from "@f1/server/testing";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

/** In this repo, so that the plugins can use the SDK. Git ignores it. */
const folder = `${import.meta.dir}/../dist/admin-${crypto.randomUUID()}`;
let home: TestHome;
/** The browser of the owner. */
let page: Page;
/** That of somebody else in the home. */
let other: Page;
let ownName: string;
let otherName: string;

beforeAll(async () => {
  home = await startTestHome({ plugins: [await writePlugin(folder, "broken", { "View.vue": "<template><p><b></p></template>\n" })] });
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
  await page.click("nav a", "Admin");
  await page.waitFor("main .name", "Edge");
  ownName = await nameOf(page);
});

afterAll(async () => {
  try {
    await home?.stop();
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

const nameOf = (browser: Page): Promise<string> => browser.evaluate(`localStorage.getItem("f1.name")`);
const waitingList = "[aria-label='Waiting for approval'] li";
/** The sign of Admin in the navigation, which says why it is there. */
const sign = (level: string, text: string) => `nav a .badge [data-severity=${level}][aria-label*="${text}"]`;
const clientRows = "[aria-label=Clients] tbody tr";
const pluginRows = "[aria-label=Plugins] tbody tr";
/** How a switch is, by its label for screen readers. */
const switchCalled = (browser: Page, label: string): Promise<{ checked: boolean; disabled: boolean } | undefined> =>
  browser.evaluate(`(() => { const found = [...document.querySelectorAll("main [role=switch]")].find(({ ariaLabel }) => ariaLabel === ${JSON.stringify(label)}); return found && { checked: found.ariaChecked === "true", disabled: found.disabled }; })()`);
const waitForSwitch = (browser: Page, label: string, state: "checked" | "unchecked") =>
  browser.waitUntil(`the switch "${label}" to be ${state}`, `[...document.querySelectorAll("main [role=switch]")].some((found) => found.ariaLabel === ${JSON.stringify(label)} && found.ariaChecked === "${state === "checked"}")`);

const roleList = (name: string) => `main select[aria-label="Role of ${name}"]`;
const roleOf = (browser: Page, name: string): Promise<{ role: string; disabled: boolean }> =>
  browser.evaluate(`(({ value, disabled }) => ({ role: value, disabled }))(document.querySelector(${JSON.stringify(roleList(name))}))`);
const waitForRole = (browser: Page, name: string, role: string) => browser.waitUntil(`${name} to have the role ${role}`, `document.querySelector(${JSON.stringify(roleList(name))})?.value === "${role}"`);

test("the sign tells that somebody waits, and the client is approved after comparing the code", async () => {
  // One plugin fails, which is more serious.
  await page.waitFor(sign("alarm", "broken has a problem"));
  other = await home.openPage();
  await other.waitFor("h1", "Waiting for approval");
  otherName = await nameOf(other);
  await page.waitFor(sign("alarm", "1 waiting for approval"));
  const code = (await other.text()).match(/\d{3} \d{3}/)![0];
  await page.waitFor(waitingList, code);
  await page.waitFor(waitingList, otherName);
  expect(await page.evaluate(`document.querySelectorAll("${clientRows}").length`)).toBe(1);

  await page.choose(`${waitingList} select`, "Developer");
  await page.click(`${waitingList} button.primary`, "Approve");
  await other.waitFor("nav a", "Admin");
  await page.waitUntilGone(waitingList);
  await page.waitUntilGone(sign("alarm", "waiting for approval"));
  await page.waitFor(clientRows, otherName);
  expect(await roleOf(page, otherName)).toEqual({ role: "role/developer", disabled: false });
});

test("installed plugins are not among the clients", async () => {
  await page.waitFor(pluginRows, "Home Assistant");
  const names: string[] = await page.evaluate(`[...document.querySelectorAll("${clientRows} .name")].map((name) => name.parentElement.textContent.match(/browser-[0-9a-f]+/)[0])`);
  expect(names.sort()).toEqual([ownName, otherName].sort());
  await page.waitFor(clientRows, "This browser");
});

test("a developer can read the lists, but not change anything, and is told why", async () => {
  await other.click("nav a", "Admin");
  await other.waitFor("main", "The role Developer may not change anything here");
  await other.waitFor(clientRows, ownName);
  await other.waitFor(pluginRows, "Explorer");
  // The configuration can be opened and read.
  const enabled = () => other.evaluate(`[...document.querySelectorAll("main :is(button, input, select)")].filter(({ disabled, title }) => !disabled && title !== "Configuration").length`);
  expect(await enabled()).toBe(0);
  // One that waits can be seen, but not approved.
  const third = await home.openPage();
  await other.waitFor(waitingList, await nameOf(third));
  expect(await enabled()).toBe(0);
  expect(await findUnreadable(other)).toEqual([]);
});

test("a client can be approved as an administrator at once", async () => {
  const name: string = await page.evaluate(`document.querySelector("${waitingList} .who").textContent.match(/browser-[0-9a-f]+/)[0]`);
  await page.choose(`${waitingList} select`, "Administrator");
  await page.click(`${waitingList} button.primary`, "Approve");
  await waitForRole(page, name, "role/administrator");
  await page.choose(roleList(name), "Guest");
  await waitForRole(page, name, "role/guest");
});

test("a browser says what it is, and is given a name when it is approved and later", async () => {
  await page.waitFor(`${clientRows} .name`, "Edge");
  const tablet = await home.openPage();
  const tabletName = await nameOf(tablet);
  await page.waitFor(waitingList, tabletName);
  await page.type(`${waitingList} input`, "Kitchen tablet");
  await page.click(`${waitingList} button.primary`, "Approve");
  await page.waitFor(`${clientRows} .name`, "Kitchen tablet");
  await page.waitFor(clientRows, tabletName);

  await page.click('[aria-label="Rename Kitchen tablet"]');
  await page.waitFor("dialog h2", "Rename Kitchen tablet");
  expect(await findUnreadable(page)).toEqual([]);
  await page.type("dialog input", "Hall tablet");
  await page.click("dialog button", "Save");
  await page.waitUntilGone("dialog");
  await page.waitFor(`${clientRows} .name`, "Hall tablet");
  await page.waitFor('[aria-label="Remove Hall tablet"]');
  // Nothing has to be approved again.
  await tablet.waitFor("nav a", "Dashboards");
});

test("a client is refused, is told so and is not counted, and can be let ask again", async () => {
  const stranger = await home.openPage();
  const name = await nameOf(stranger);
  await page.waitFor(waitingList, name);
  await page.click(`${waitingList} button`, "Refuse");
  await stranger.waitFor("h1", "This browser has been refused");
  await page.waitUntilGone(waitingList);
  await page.waitUntilGone(sign("alarm", "waiting for approval"));
  // It is told again after a reload.
  await stranger.reload();
  await stranger.waitFor("h1", "This browser has been refused");
  await page.click("main summary", "Refused, 1");
  await page.waitFor('[aria-label="Refused clients"]', name);
  expect(await findUnreadable(page)).toEqual([]);
  await page.click('[aria-label="Refused clients"] button', "Let it ask again");
  await stranger.waitFor("h1", "Waiting for approval");
  await page.click(`${waitingList} button.primary`, "Approve");
  // One that is approved without a choice is a guest.
  await stranger.waitFor("nav a", "Dashboards");
  await stranger.waitUntilGone("nav a", "Admin");
});

test("the last administrator cannot be disabled or stop being one, and the hub refuses it too", async () => {
  expect(await roleOf(page, ownName)).toEqual({ role: "role/administrator", disabled: true });
  expect((await switchCalled(page, `${ownName} is enabled`))!.disabled).toBe(true);
  // As in a page that does not know it yet.
  await page.evaluate(`[...document.querySelectorAll("main [role=switch]")].find(({ ariaLabel }) => ariaLabel === ${JSON.stringify(`${ownName} is enabled`)}).disabled = false`);
  await page.click("main [role=switch]", `${ownName} is enabled`);
  await page.waitFor(`${clientRows} [role=alert]`, "is the last administrator");
  expect((await switchCalled(page, `${ownName} is enabled`))!.checked).toBe(true);

  await page.choose(roleList(otherName), "Administrator");
  await waitForRole(page, otherName, "role/administrator");
  // Both may change things now, at once.
  await other.waitUntilGone("main", "The role Developer may not change anything here");
  expect((await switchCalled(page, `${ownName} is enabled`))!.disabled).toBe(false);
  expect((await switchCalled(other, `${ownName} is enabled`))!.disabled).toBe(false);
  await page.choose(roleList(otherName), "Developer");
  await other.waitFor("main", "The role Developer may not change anything here");
  await waitForRole(page, otherName, "role/developer");
});

test("a switch is used with the keyboard several times in a row", async () => {
  const label = `${otherName} is enabled`;
  await page.evaluate(`[...document.querySelectorAll("main [role=switch]")].find(({ ariaLabel }) => ariaLabel === ${JSON.stringify(label)}).focus()`);
  for (const state of ["unchecked", "checked"] as const) {
    await page.press("Space");
    await waitForSwitch(page, label, state);
    expect(await page.evaluate("document.activeElement.ariaLabel")).toBe(label);
  }
});

test("a client is disabled and enabled, and is removed in one step after a question", async () => {
  await page.click("main [role=switch]", `${otherName} is enabled`);
  await other.waitFor("h1", "This browser is disabled");
  await page.click("main [role=switch]", `${otherName} is enabled`);
  await other.waitFor("main", "The role Developer may not change anything here");

  // Not one's own browser, which is also the last administrator.
  expect(await page.evaluate(`[...document.querySelectorAll("${clientRows} button")].some(({ ariaLabel }) => ariaLabel === ${JSON.stringify(`Remove ${ownName}`)})`)).toBe(false);
  await page.click(`[aria-label="Remove ${otherName}"]`);
  await page.waitFor("dialog", "It is connected now");
  expect(await findUnreadable(page)).toEqual([]);
  // The button has another colour under the mouse.
  await page.moveMouse("dialog button.danger");
  expect(await page.evaluate(`document.querySelector("dialog button.danger").matches(":hover")`)).toBe(true);
  expect(await findUnreadable(page)).toEqual([]);
  await page.click("dialog button", "Cancel");
  await page.waitUntilGone("dialog");
  await page.waitFor(clientRows, otherName);
  await page.click(`[aria-label="Remove ${otherName}"]`);
  await page.click("dialog button", "Remove");
  await other.waitFor("h1", "Waiting for approval");
  await page.waitUntilGone(clientRows, otherName);
  await page.waitUntilGone("dialog");
  await page.waitFor(waitingList, otherName);
  await page.waitFor(sign("alarm", "1 waiting for approval"));
});

test("browsers that are not used are removed together, chosen by the computer that they are on", async () => {
  const administrator = await home.connectAdministrator();
  for (const name of ["old-1", "old-2"]) {
    const old = new WebSocket(home.address.replace("http", "ws"), { headers: { origin: home.address } } as never);
    await new Promise((resolve) => (old.onopen = resolve));
    old.send(JSON.stringify({ op: "hello", protocol: [1], name, secret: `made-up ${name}`, description: "Edge on Windows" }));
    await page.waitFor(waitingList, name);
    await administrator.call(`client/${name}:calls.approve`);
    old.close();
  }
  administrator.close();
  await page.waitUntil("both to be gone", `[...document.querySelectorAll("${clientRows}")].filter((row) => /old-/.test(row.innerText) && /\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d/.test(row.innerText)).length === 2`);
  await page.click("button", "Remove those not used");
  await page.waitFor("dialog legend", "Browsers on this computer");
  await page.resize(390, 844);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findUnreadable(page)).toEqual([]);
  await page.resize(1400, 950);
  await page.click("dialog legend label", "Browsers on this computer");
  await page.waitFor("dialog button.danger", "Remove");
  await page.click("dialog button.danger");
  await page.waitUntilGone("dialog");
  await page.waitUntilGone(clientRows, "old-");
  await page.waitFor(clientRows, ownName);
});

test("a plugin is disabled and enabled, except for the admin plugin itself", async () => {
  await page.waitFor("nav a", "Explorer");
  // On from the start.
  await waitForSwitch(page, "Explorer is enabled", "checked");
  await page.click("main [role=switch]", "Explorer is enabled");
  await page.waitUntilGone("nav a", "Explorer");
  await waitForSwitch(page, "Explorer is enabled", "unchecked");
  await page.click("main [role=switch]", "Explorer is enabled");
  await page.waitFor("nav a", "Explorer");
  expect(await switchCalled(page, "Admin is enabled")).toEqual({ checked: true, disabled: true });
});

test("the configuration of a plugin is shown and changed in a window, and only a plugin that has some has a button for it", async () => {
  const buttons: string[] = await page.evaluate(`[...document.querySelectorAll("${pluginRows} button")].map(({ ariaLabel }) => ariaLabel).filter((label) => label?.startsWith("Configuration"))`);
  expect(buttons).toEqual(["Configuration of Flows", "Configuration of Home Assistant"]);
  await page.click(`${pluginRows} button`, "Configuration of Flows");
  await page.waitFor("dialog[open]", "When the versions that no flow has are removed");
  expect(await findUnreadable(page)).toEqual([]);
  await page.choose('dialog select[aria-label="Remove old versions of script types"]', "At once");
  await page.click("dialog button", "Save configuration");
  const administrator = await home.connectAdministrator();
  const configured = async () => ((await administrator.get("flow/engine:config")) as { removeOldVersions: string }).removeOldVersions;
  while ((await configured()) !== "atOnce") await Bun.sleep(5);
  // It is taken away again, so that the default is used.
  await page.click('dialog button[aria-label^="Clear"]');
  while ((await configured()) !== "onStart") await Bun.sleep(5);
  await page.press("Escape");
  await page.waitUntilGone("dialog");
});

test("the settings of Home Assistant are corrected in the window, which says what is wrong and never shows the token", async () => {
  await page.click(`${pluginRows} button`, "Configuration of Home Assistant");
  await page.waitFor("dialog[open]", "Address");
  await page.type('dialog input[aria-label="Token"]', "wrong-token");
  await page.click("dialog button", "Save configuration");
  await page.waitFor("dialog [role=alert]", "did not accept the token");
  expect(await findUnreadable(page)).toEqual([]);
  await page.type('dialog input[aria-label="Token"]', home.homeAssistant.token);
  await page.click("dialog button", "Save configuration");
  await page.waitUntilGone("dialog [role=alert]");
  expect(await page.evaluate("document.documentElement.outerHTML")).not.toContain(home.homeAssistant.token);
  await page.press("Escape");
  await page.waitUntilGone("dialog");
});

test("the list of plugins says what is wrong with each", async () => {
  await page.waitFor(pluginRows, "The UI could not be compiled");
  expect(await page.evaluate(`[...document.querySelectorAll("${pluginRows}")].filter((row) => row.querySelector("p")).map((row) => row.querySelector(".name").textContent)`)).toEqual(["broken"]);
  const health: string[] = await page.evaluate(`[...document.querySelectorAll("${pluginRows} .health")].map(({ ariaLabel }) => ariaLabel)`);
  expect(health).toContain("broken: has a problem");
  expect(health.filter((label) => label.endsWith(": no problems"))).toHaveLength(health.length - 1);
});

test("everything can be read in another theme too, and used on a phone", async () => {
  await page.click("main [role=switch]", "Explorer is enabled");
  await waitForSwitch(page, "Explorer is enabled", "unchecked");
  await page.waitFor('.health[aria-label="Explorer: is disabled"]');
  expect(await findUnreadable(page)).toEqual([]);
  await page.click("header button", "Theme");
  await page.click("label", "Violet");
  await page.press("Escape");
  expect(await findUnreadable(page)).toEqual([]);
  await page.resize(390, 760);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
  // Nothing in a table is outside the view either.
  expect(await page.evaluate(`(() => { const { scrollWidth, clientWidth } = document.querySelector("main .content"); return scrollWidth - clientWidth; })()`)).toBe(0);
});
