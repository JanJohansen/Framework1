// @plugins orchestrator, pi, simple-harness
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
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

test("a project is made from a folder with a repo, one with files that are not in Git shows them first, and they are then put there", async () => {
  await Bun.write(`${app.folder}/secret.txt`, "Not for Git");
  await page.click("main button", "New project");
  await page.type("main form input[placeholder^='C:']", app.folder);
  await page.click("main form button", "Make the project");
  await page.waitFor("main form .not-in-git", "secret.txt");
  await page.type("main form input[placeholder^='C:']", repo.folder);
  await page.click("main form button", "Make the project");
  await page.waitFor("main form code", repo.folder);
  expect(await page.evaluate("location.hash")).toBe("#/orchestrator/configuration/project-1");
  await page.waitFor("main .entry.selected", "project");
  await rm(`${app.folder}/secret.txt`);
  await Bun.write(`${app.folder}/hello.txt`, "For Git");
  await page.goTo(`${app.address}/#/orchestrator/configuration`);
  await page.click("main button", "New project");
  await page.type("main form input[placeholder^='C:']", app.folder);
  await page.click("main form button", "Make the project");
  await page.waitFor("main form .not-in-git", "hello.txt");
  await page.click("main form button", "Put them in Git");
  await page.waitFor("main .entry.selected", "word-counter");
  await page.goTo(`${app.address}/#/orchestrator/configuration/project-1`);
  await page.waitFor("main form code", repo.folder);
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

test("a team definition shows who is in it, and leads to the agent definitions", async () => {
  const administrator = await app.connectAdministrator("office");
  await administrator.call("orchestrator/team-definitions:calls.makeUsual", { harness: "simple-harness", models: [] });
  await page.click("main .entry", "Team for software");
  for (const name of ["You", "Project manager", "Developer 1", "Developer 2", "Tester"]) await page.waitFor("main [data-node]", name);
  await page.type("main .editor .name", "Our team");
  await page.click("main .editor button", "Save");
  await page.waitFor("main .entry.selected", "Our team");
  await page.click("main [data-node=tester] .agent");
  await page.click("main .editor aside button", "Open its definition");
  await page.waitFor("main .entry.selected", "Tester");
});
