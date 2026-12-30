import { afterAll, beforeAll, expect, test } from "bun:test";
import { waitForEntries, type Page } from "@f1/browser-test";
import { makePracticeRepo, type PracticeRepo } from "../plugins/orchestrator/test/practice-repo.ts";
import { startTestAgents, type TestAgents } from "./agents.ts";

let app: TestAgents;
let page: Page;
let repo: PracticeRepo;

beforeAll(async () => {
  [app, repo] = await Promise.all([startTestAgents(), makePracticeRepo()]);
  page = await app.openAsAdministrator();
  await waitForEntries(page, 5);
  await page.goTo(`${app.address}/#/orchestrator/configuration`);
});
afterAll(async () => {
  await app?.stop();
  await repo?.remove();
});

test("a project is made from a folder with a repo, and one without is refused with the reason", async () => {
  await page.click("main button", "New project");
  await page.type("main form input[placeholder^='C:']", app.folder);
  await page.click("main form button", "Make the project");
  await page.waitFor("main form [role='alert']", "Git repo");
  await page.type("main form input[placeholder^='C:']", repo.folder);
  await page.click("main form button", "Make the project");
  await page.waitFor("main form code", repo.folder);
  expect(await page.evaluate("location.hash")).toBe("#/orchestrator/configuration/project-1");
  await page.waitFor("main .entry.selected", "project");
});

test("its commands are saved, and a definition is one click away", async () => {
  await page.type("main form textarea", "bun test\nbun run test");
  await page.click("main form button", "Save");
  const administrator = await app.connectAdministrator("office");
  await page.waitFor("main form button[disabled]", "Save");
  expect(await administrator.get("orchestrator/project-1:outputs.allowedCommands.value")).toEqual(["bun test", "bun run test"]);
  await page.click("main button", "New definition");
  await page.waitFor("main form button", "Make the definition");
  await page.click("main .entry", "project");
  await page.waitFor("main form code", repo.folder);
});

test("a team definition says who is in it, and leads to the agent definitions", async () => {
  const administrator = await app.connectAdministrator("office");
  await administrator.call("orchestrator/team-definitions:calls.makeUsual", { harness: "simple-harness", models: [] });
  await page.click("main .entry", "Team for software");
  await page.waitFor("main form li", "2 × Developer, with work from Project manager");
  await page.type("main form input", "Our team");
  await page.click("main form button", "Save");
  await page.waitFor("main .entry.selected", "Our team");
  await page.click("main form li button", "Tester");
  await page.waitFor("main .entry.selected", "Tester");
});
