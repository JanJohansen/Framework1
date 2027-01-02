// @plugins admin, dashboard, explorer, notifications, printers
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, rm } from "node:fs/promises";
import { findTooSmall, findUnreadable, openTab, startTestApp, waitForEntries, type Page, type TestApp } from "@f1/browser-test";
import { defineType, defineValueType } from "@f1/sdk";
import { pluginsOf } from "@f1/server";
import { writePlugin } from "@f1/server/testing";
import printShop from "../src/app.ts";

// The switch of the shop is used instead of that of F1, also by plugins that know nothing of the shop.
let shop: TestApp;
let page: Page;

beforeAll(async () => {
  shop = await startTestApp({ app: printShop });
  page = await shop.openAsAdministrator();
  await waitForEntries(page, 6);
});
afterAll(() => shop?.stop());

/** Fails if one of the switches in the view is another, or if there are none. */
async function findOtherSwitches() {
  await page.waitFor("main .press");
  return page.evaluate(`[...document.querySelectorAll("main [role=switch]:not(.press)")].map(({ ariaLabel }) => ariaLabel)`);
}

test("a printer is opened and closed with it in the Explorer", async () => {
  await page.click("nav a", "Explorer");
  await page.type("[type=search]", "printer");
  await page.click(".objects button", "Large printer");
  expect(await findOtherSwitches()).toEqual([]);
  await page.waitFor(".press[aria-checked=true] .printed", "ON");
  await page.click("main .press");
  await page.waitFor(".press[aria-checked=false] .printed", "OFF");
  await page.waitFor(".object .port .value-button", "false");
  // The label of the input leads to it, as with any control.
  expect(await page.evaluate(`document.querySelector("main .press").id`)).toBe("input-open");
});

test("it is on a dashboard, in a configuration, and in the lists of Admin and Notifications", async () => {
  const administrator = await shop.connectAdministrator();
  const cards = [{ key: "c1", x: 0, y: 0, width: 5, height: 5, type: "object", object: "printers/fast" }];
  const board = await administrator.call("dashboard/dashboards:calls.create", { name: "Printers", layout: { screen: "computer", cards } } as never);
  await page.goTo(`${shop.address}/#/${board}`);
  await page.waitFor("[data-card]", "Open");
  expect(await findOtherSwitches()).toEqual([]);
  await page.click("nav a", "Admin");
  await page.waitFor("main", "Clients");
  expect(await findOtherSwitches()).toEqual([]);
  await page.click("nav a", "Notifications");
  await page.click("[aria-label=Part] button", "Sources");
  await page.waitFor("main table", "Recipients");
  expect(await findOtherSwitches()).toEqual([]);
  const source: string = await page.evaluate(`document.querySelector("main .press").ariaLabel.replace("Enable ", "")`);
  await page.click("nav a", "Explorer");
  await page.type("[type=search]", source);
  await page.click(".objects button", source);
  await openTab(page, "Configuration");
  await page.waitFor("[data-field=enabled] .press");
  expect(await findUnreadable(page)).toEqual([]);
  await page.resize(390, 844);
  await page.standStill();
  expect(await findTooSmall(page)).toEqual([]);
});

test("the theme Workshop changes the shapes, and everything can still be read", async () => {
  await page.resize(1400, 900);
  await page.goTo(`${shop.address}/#/admin`);
  await page.waitFor("[role=tab]", "Backup");
  await page.evaluate(`localStorage.setItem("f1.page.theme", '"workshop"')`);
  await page.reload();
  await page.waitFor("[role=tab][aria-selected=true]", "Clients and plugins");
  // The tabs are there before what they show has been loaded.
  await page.waitFor("main .card");
  const styleOf = (selector: string, name: string) => page.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}))[${JSON.stringify(name)}]`);
  expect(await styleOf("[role=tab][aria-selected=true]", "backgroundColor")).toBe("rgb(182, 227, 75)");
  expect(await styleOf(".card", "borderTopWidth")).toBe("3px");
  expect(await styleOf(".card", "borderTopLeftRadius")).toBe("0px");
  expect(await findUnreadable(page)).toEqual([]);
});

test("a control that cannot be drawn is replaced by that of F1, whether it is of the app or of a plugin", async () => {
  // Beside the other packages, so that they find the SDK.
  const folder = `${import.meta.dir}/../dist/controls-${crypto.randomUUID()}`;
  const broken = (text: string) => `<script setup lang="ts">\nthrow new Error("${text}");\n</script>\n<template><i>Never seen</i></template>\n`;
  await mkdir(folder, { recursive: true });
  let other: TestApp | undefined;
  try {
    const { uiFile } = await writePlugin(folder, "ui", { "index.ts": 'import { defineAppUi } from "@f1/sdk/vue";\nimport Broken from "./Broken.vue";\nexport default defineAppUi({ controls: { switch: Broken } });\n', "Broken.vue": broken("No switch today") });
    const levels = await writePlugin(folder, "levels", {
      "index.ts": 'import Broken from "./Broken.vue";\nexport default { valueRenderers: [{ valueType: "test-administrator.level@1", control: Broken, text: () => { throw new Error("No words"); } }] };\n',
      "Broken.vue": broken("No level today"),
    });
    // It has another UI under the same name, which would otherwise replace the one that another test is using.
    other = await startTestApp({ app: { ...printShop, uiFile }, plugins: [...pluginsOf(printShop), levels], hasOwnUiFolder: true });
    const owner = await other.connectAdministrator();
    const level = defineValueType({ name: "test-administrator.level@1", valueType: { type: "number@1", min: 0, max: 9, unit: "bar" } });
    const press = defineType({ name: "test-administrator.press@1", inputs: { on: { portType: "state", valueType: "boolean@1" }, level: { portType: "state", valueType: level } }, outputs: { level: { portType: "state", valueType: level } } });
    owner.announce("press", { type: [press], name: "Old press", outputs: { level: { value: 4 } }, onInput: { on() {}, level() {} } });
    const second = await other.openAsAdministrator();
    await waitForEntries(second, 6);
    await second.click("nav a", "Explorer");
    await second.type("[type=search]", "press");
    await second.click(".objects button", "Old press");
    await second.waitFor(".port .switch[role=switch]");
    await second.waitFor('.port .slider [aria-label="Level"][max="9"]');
    await second.waitFor(".port .value-button", "4bar");
    expect(await second.text()).not.toContain("Never seen");
    const problems = second.problems.splice(0).join("\n");
    for (const text of ["No switch today", "No level today", "No words"]) expect(problems).toContain(text);
  } finally {
    await other?.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});
