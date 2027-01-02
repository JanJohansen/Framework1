// @plugins admin, dashboard, explorer, flow, history
import { afterAll, beforeAll, expect, test } from "bun:test";
import { defineType, type Client, type LiveObject } from "@f1/sdk";
import { findTooSmall, findUnreadable, type Page } from "@f1/browser-test";
import { openAs, openTab, settle, startTestHome, waitForEntries, type TestHome } from "./home.ts";

// Roles: what a guest has, a protected object, the editor in Admin, what the Explorer says about access, and an object that disappears.
let home: TestHome;
let other: Client;
let page: Page;
let guest: Page;
let guestName: string;
/** How often the siren has sounded. */
let sounded = 0;

const siren = "test-administrator/siren";
const card = (key: string, more = "") => `[data-card="${key}"] ${more}`;
const entries = (on: Page): Promise<string[]> => on.evaluate(`[...document.querySelectorAll("nav a")].map((entry) => entry.textContent.trim())`);
const untilHash = (wanted: string) => page.waitUntil(`the address ${wanted}`, `decodeURIComponent(location.hash) === ${JSON.stringify(wanted)}`);
const rulesOf = async (role: string) => Object.fromEntries(Object.entries(((await other.get(role)) as LiveObject).outputs).map(([name, { value }]) => [name, value]));
async function goTo(on: Page, path: string) {
  await on.goTo(`${home.address}/#/${path}`);
  await on.reload();
}

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  other.announce("siren", {
    name: "Siren",
    type: [defineType({ name: "test-administrator.siren@1", outputs: {} })],
    tags: { protected: ["yes"], room: ["Hall"] },
    definition: {
      inputs: { volume: { portType: "state", valueType: { type: "number@1", min: 0, max: 10 }, name: "Volume" } },
      outputs: { volume: { portType: "state", valueType: { type: "number@1", min: 0, max: 10 }, name: "Volume", recording: true } },
      calls: { sound: { name: "Sound" } },
    },
    outputs: { volume: { value: 7 } },
    onInput: { volume() {} },
    onCall: { sound: () => void sounded++ },
  } as never);
  await settle(other);
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
  guest = await openAs(home, other, "role/guest");
  guestName = await guest.evaluate(`localStorage.getItem("f1.name")`);
  await waitForEntries(guest, 2);
});
afterAll(async () => {
  other?.close();
  await home?.stop();
});

test("a guest has Dashboards and Notifications, and the addresses of other pages say that the role may not open them", async () => {
  expect((await entries(guest)).sort()).toEqual(["Dashboards", "Notifications"]);
  for (const [path, title] of [["explorer", "Explorer"], ["history/browse", "History"], ["flow", "Flows"], ["admin/roles", "Admin"]] as const) {
    await goTo(guest, path);
    await guest.waitFor("main", `The role of this browser may not open ${title}`);
  }
  expect(await findUnreadable(guest)).toEqual([]);
});

test("a guest sees the values of a protected object without controls, and presses a button that starts a flow with it", async () => {
  const flow = (await other.call("flow/engine:calls.create", { name: "Alarm" } as never)) as string;
  const nodes = [{ id: "button", x: 0, y: 0, type: "flow.button@2", settings: {}, name: "Panic" }, { id: "siren", x: 300, y: 0, object: siren }];
  await other.call(`${flow}:calls.saveDraft` as never, { flowGraph: { nodes, links: [{ id: "l1", from: { node: "button", port: "outputs.clicked" }, to: { node: "siren", port: "calls.sound" } }] } } as never);
  await other.call(`${flow}:calls.deploy` as never, {} as never);
  const view = (await other.call("history/views:calls.create", { name: "Loudness", view: { shown: [{ object: siren, output: "volume" }], period: { length: 3_600_000 } } } as never)) as string;
  const place = (key: string, x: number, more: object) => ({ key, x, y: 0, width: 12, height: 12, ...more });
  const cards = [place("c1", 0, { type: "object", object: siren }), place("c2", 12, { type: "object", object: `${flow}/button` }), place("c3", 24, { type: "value", object: siren, output: "volume" }), place("c4", 36, { type: "object", object: view })];
  const board = (await other.call("dashboard/dashboards:calls.create", { name: "Hall", layout: { screen: "computer", columns: 48, cards } } as never)) as string;

  await goTo(guest, board);
  await guest.waitFor(card("c1", ".read-only"), "The role Guest may not use it, because of the tag “protected”");
  await guest.waitFor(card("c1"), "7");
  expect(await guest.evaluate(`document.querySelectorAll(${JSON.stringify(card("c1", ":is(input, button, select, [role=slider])"))}).length`)).toBe(0);
  await guest.click(card("c2", "button"));
  while (sounded === 0) await Bun.sleep(5);

  // History is not for guests, so neither a value nor a saved view leads there.
  await guest.waitFor(card("c3", ".value"), "7");
  await guest.waitFor(card("c4", "svg"));
  for (const key of ["c3", "c4"]) expect(await guest.evaluate(`document.querySelectorAll(${JSON.stringify(card(key, ":is(button, a)"))}).length`)).toBe(0);
  expect(await findUnreadable(guest)).toEqual([]);

  // An administrator has the controls, and the links.
  await goTo(page, board);
  await page.waitFor(card("c1", "button"), "Sound");
  await page.click(card("c4", "button"), "Loudness");
  await untilHash(`#/history/browse:view=${view}`);
});

test("the Explorer says what each role may do with an object, and which rule decides it", async () => {
  await goTo(page, `explorer/${siren}`);
  await openTab(page, "About");
  const access = 'section[aria-label="Access by role"]';
  await page.waitFor(access, "because of the tag “protected”");
  const text: string = await page.evaluate(`document.querySelector(${JSON.stringify(access)}).innerText.replace(/\\s+/g, " ")`);
  for (const part of ["Administrator Administer", "Guest Read because of the tag “protected”", "Developer Change because of the base level"]) expect(text).toContain(part);
  expect(await findUnreadable(page)).toEqual([]);
});

test("a role is copied and changed in Admin, and each change holds at once", async () => {
  await goTo(page, "admin/roles/guest");
  await page.waitFor("section h2", "Guest");
  await page.click("[aria-label='Copy the role Guest']");
  await page.type("dialog input", "Hall tablet");
  await page.click("dialog button", "Add");
  await untilHash("#/admin/roles/hall-tablet");
  await page.waitFor("section h2", "Hall tablet");
  expect(await rulesOf("role/hall-tablet")).toMatchObject({ isBuiltIn: false, baseLevel: (await rulesOf("role/guest")).baseLevel, tagRules: (await rulesOf("role/guest")).tagRules });
  await other.call(`client/${guestName}:calls.setRole` as never, { role: "role/hall-tablet" } as never);

  // The card changes while it is looked at.
  await guest.waitFor(card("c1", ".read-only"), "The role Hall tablet may not use it");
  await page.click("[aria-label='Remove the rule for protected']");
  await guest.waitFor(card("c1", "button"), "Sound");
  await guest.waitUntilGone(card("c1", ".read-only"));

  await page.type("input[aria-label='Tag']", "room");
  await page.type("input[aria-label='Value of the tag']", "Hall");
  await page.choose("select[aria-label='Level of the new rule for tags']", "None");
  await page.click("section[aria-label=Tags] button", "Add rule");
  await page.waitFor("section[aria-label=Tags] li", "room = Hall");
  // For this client, the object does not exist any more.
  await guest.waitFor(card("c1"), "There is no such object any more");
  await guest.waitFor(card("c3", ".value"), "Gone");
  await page.choose("select[aria-label='Level for room = Hall']", "Use");
  await guest.waitFor(card("c1", "button"), "Sound");
  await guest.waitFor(card("c3", ".value"), "7");

  await page.type("input[aria-label='ID of the object']", "plugin/explorer");
  await page.choose("select[aria-label='Level of the new rule for single objects']", "Use");
  await page.click("section[aria-label='Single objects'] button", "Add rule");
  await guest.waitFor("nav a", "Explorer");
  await page.click("[aria-label='Remove the rule for plugin/explorer']");
  await guest.waitUntilGone("nav a", "Explorer");
});

test("a role is renamed, and is removed when no client has it", async () => {
  const remove = "[aria-label='Remove the role Kitchen tablet']";
  await page.click("[aria-label='Rename the role Hall tablet']");
  await page.type("dialog input", "Kitchen tablet");
  await page.click("dialog button", "Save");
  await page.waitFor("section h2", "Kitchen tablet");
  // The address is made of the ID, which stays.
  await untilHash("#/admin/roles/hall-tablet");
  await page.waitFor(`${remove}:disabled`);
  await other.call(`client/${guestName}:calls.setRole` as never, { role: "role/guest" } as never);
  await page.click(`${remove}:enabled`);
  await page.click("dialog button", "Remove");
  await untilHash("#/admin/roles");
  await page.waitUntilGone("[aria-label=Roles] li", "Kitchen tablet");
});

test("the role Administrator cannot be changed, and somebody who is no administrator can only read the roles", async () => {
  await goTo(page, "admin/roles/administrator");
  await page.waitFor("section", "cannot be changed, so that nobody is locked out");
  expect(await page.evaluate(`document.querySelectorAll("[aria-label='The role Administrator'] :is(select, input)").length`)).toBe(0);
  const developer = await openAs(home, other, "role/developer");
  await waitForEntries(developer, 6);
  await developer.goTo(`${home.address}/#/admin/roles/guest`);
  await developer.waitFor("select[aria-label='Base level']:disabled");
  expect(await developer.evaluate(`document.querySelectorAll("[aria-label='The role Guest'] :is(select, input, button):enabled").length`)).toBe(0);
});

test("on a phone nothing sticks out, and everything can be read and hit", async () => {
  await page.resize(390, 844);
  await goTo(page, "admin/roles/guest");
  await page.waitFor("select[aria-label='Base level']");
  expect(await page.evaluate("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findUnreadable(page)).toEqual([]);
});
