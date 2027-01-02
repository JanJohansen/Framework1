// @plugins orchestrator, model-providers, simple-harness
import { afterAll, beforeAll, expect, test } from "bun:test";
import { waitForEntries, type Page } from "@f1/browser-test";
import type { Client } from "@f1/sdk";
import { startMadeUpModel, type MadeUpModel } from "@f1/orchestrator-sdk/testing";
import { startTestAgents, type TestAgents } from "./agents.ts";

let app: TestAgents;
let page: Page;
let owner: Client;
let second: MadeUpModel;

beforeAll(async () => {
  app = await startTestAgents();
  second = startMadeUpModel(undefined, { models: ["cloud/large", "cloud/small"] });
  owner = await app.connectAdministrator("office");
  page = await app.openAsAdministrator();
  await waitForEntries(page, 5);
  await page.goTo(`${app.address}/#/orchestrator/configuration`);
});
afterAll(async () => {
  await app?.stop();
  await second?.stop();
});
const list = "main [aria-label='Model providers']";

test("the address that the harnesses had is a model provider, which has a place in the address", async () => {
  await page.waitFor(`${list} .entry`, "1 model, used without being chosen");
  await page.click(`${list} .entry .open`);
  await page.waitFor("main .details li", "made-up/model");
  expect(await page.evaluate("location.hash")).toMatch(/^#\/orchestrator\/configuration\/model-provider-/);
});

test("a new one is added, gets a key that is not shown, and is moved to the front", async () => {
  await page.click(`${list} button`, "New model provider");
  await page.type("main form input[placeholder='Unsloth']", "Cloud");
  await page.type("main form input[placeholder^='http']", second.address);
  await page.click("main form button", "Create model provider");
  await page.waitFor("main .details li", "cloud/large");
  expect(await page.evaluate("location.hash")).toBe("#/orchestrator/configuration/model-provider-cloud");
  await page.type("main .details input[type=password]", "very-secret");
  await page.click("main .details button", "Save configuration");
  await page.waitFor("main .details input[placeholder^='set,']");
  await page.click(`${list} button[aria-label='Use Cloud earlier']`);
  await page.waitFor(`${list} .entry:first-of-type`, "Cloud");
  expect(second.keys.at(-1)).toBe("Bearer very-secret");
  expect(await page.evaluate("document.documentElement.outerHTML.includes('very-secret')")).toBe(false);
});

test("the models of an agent are chosen among those of all model providers, and are named with them", async () => {
  await page.click("main button", "New definition");
  await page.waitFor("main .models option", "cloud/small, Cloud");
  await page.evaluate(`(() => { const list = document.querySelector("main .models select"); list.value = "cloud:cloud/small"; list.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await page.waitFor("main .models .model", "1. cloud/small, Cloud");
});

test("one is removed after a question, and the page goes back to the configuration", async () => {
  await page.goTo(`${app.address}/#/orchestrator/configuration/model-provider-cloud`);
  await page.click("main .details button", "Remove");
  await page.click("main .details button", "Remove Cloud");
  await page.waitUntil("the list", "location.hash === '#/orchestrator/configuration'");
  await expect(owner.get("model-providers/cloud")).rejects.toThrow();
});
