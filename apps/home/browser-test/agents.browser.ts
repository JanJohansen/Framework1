// @plugins admin, model-providers, orchestrator, simple-harness
import { afterAll, beforeAll, expect, test } from "bun:test";
import { findUnreadable, saveConfiguration, startTestApp, waitForEntries, type Page, type TestApp } from "@f1/browser-test";
import { startMadeUpModel, type MadeUpModel } from "@f1/model-providers-sdk/testing";
import type { Client } from "@f1/sdk";
import home1 from "../src/app.ts";

// An administrator adds the plugins for agents in Admin of Home 1, and an agent answers there. The tests build on each other, as a user does.
let home: TestApp;
let page: Page;
let administrator: Client;
let model: MadeUpModel;

beforeAll(async () => {
  model = startMadeUpModel();
  model.answerWith(({ last }) => ({ says: `You said: ${last}` }));
  home = await startTestApp({
    // Without those that reach something in the real home.
    app: { ...home1, approvedPlugins: ["admin", "dashboard", "notifications"] },
    // The usual address would lead to what really runs on this computer.
    prepare: (dataFolder) => saveConfiguration(dataFolder, "simple-harness/models", { address: model.address }),
  });
  administrator = await home.connectAdministrator();
  page = await home.openAsAdministrator();
  await waitForEntries(page, 3);
});
afterAll(async () => {
  await home?.stop();
  await model.stop();
});

test("the plugins for agents are added in Admin, and are not there from the start", async () => {
  expect(home1.approvedPlugins).not.toContain("orchestrator");
  await page.click("nav a", "Admin");
  for (const title of ["Agents", "Model providers", "Simple harness"]) {
    await page.click(`[aria-label="Add ${title}"]`);
    await page.click("dialog button.primary", "Add");
    await page.waitUntilGone("dialog");
    await page.waitFor("tbody tr", title);
  }
  await page.waitFor("nav a", "Agents");
});

test("an agent gets a folder of its own, and answers", async () => {
  for (const id of ["orchestrator/members", "simple-harness/type"]) while ((await administrator.get(`${id}:online` as string).catch(() => false)) !== true) await Bun.sleep(5);
  await page.click("nav a", "Agents");
  await page.goTo(`${home.address}/#/orchestrator/configuration/new`);
  await page.type(`input[placeholder="Developer"]`, "House agent");
  await page.choose("form select", "Simple harness");
  await page.click("button", "Create definition");
  await page.waitFor("h2", "House agent");
  await page.goTo(`${home.address}/#/orchestrator/agents/new`);
  await page.choose("form select", "House agent");
  await page.type(`input[placeholder="Developer 1"]`, "House agent");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click("button", "Create agent");
  await page.waitFor(".status", "Free");
  await page.click("summary", "without asking");
  await page.waitFor("code", "member-1");
  await page.type(`[aria-label="Write to House agent"]`, "Is the door closed?");
  await page.click("main .agent form button", "Send");
  await page.waitFor("main", "You said: Is the door closed?");
});

test("the page Agents is only for the roles that may use it", async () => {
  const entries = (of: Page) => of.evaluate(`[...document.querySelectorAll("nav a .name")].map(({ textContent }) => textContent.trim())`) as Promise<string[]>;
  for (const [role, has] of [["role/guest", false], ["role/developer", true]] as const) {
    const other = await home.openPage();
    await other.waitFor("h1", "Waiting for approval");
    await administrator.call(`client/${await other.evaluate(`localStorage.getItem("f1.name")`)}:calls.approve`, { role });
    await other.waitFor("nav a", "Dashboards");
    await other.standStill();
    expect({ role, has: (await entries(other)).includes("Agents") }).toEqual({ role, has });
    if (has) continue;
    await other.goTo(`${home.address}/#/orchestrator/agents/member-1`);
    await other.standStill();
    expect(await other.evaluate("document.body.innerText")).not.toContain("Is the door closed?");
  }
});
