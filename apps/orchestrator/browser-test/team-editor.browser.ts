// @plugins orchestrator, simple-harness
import { afterAll, beforeAll, expect, test } from "bun:test";
import { findUnreadable, waitForEntries, type Page } from "@f1/browser-test";
import { makePracticeRepo, type PracticeRepo } from "../plugins/orchestrator/test/practice-repo.ts";
import type { TeamPlan } from "../plugins/orchestrator/src/types/own-types.ts";
import { startTestAgents, type TestAgents } from "./agents.ts";

/* A team is made and changed in the editor of its definition. */

let app: TestAgents;
let page: Page;
let repo: PracticeRepo;
let administrator: Awaited<ReturnType<TestAgents["connectAdministrator"]>>;
const definition = "orchestrator/team-definition-1";
const planOf = async (id: string) => (await administrator.get(`${id}:outputs.plan.value`)) as TeamPlan;
const count = (selector: string) => page.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`) as Promise<number>;
const node = (key: string) => `main [data-node="${key}"]`;
const save = async () => {
  await page.click("main .editor button", "Save");
  // Save is disabled while it saves too. Remove is disabled only then.
  await page.waitFor("main .editor .card-heading:has(button.primary[disabled]) button.danger:not([disabled])", "Remove");
};

beforeAll(async () => {
  [app, repo] = await Promise.all([startTestAgents(), makePracticeRepo()]);
  administrator = await app.connectAdministrator("office");
  await administrator.call("orchestrator/team-definitions:calls.makeUsual", { harness: "simple-harness", models: [] });
  const project = await administrator.call("orchestrator/projects:calls.create", { name: "Practice", folder: repo.folder });
  await administrator.call("orchestrator/teams:calls.create", { name: "Our team", definition, project });
  page = await app.openAsAdministrator();
  await waitForEntries(page, 5);
  await page.resize(1500, 950);
  await page.goTo(`${app.address}/#/orchestrator/configuration/team-definition-1`);
  await page.waitFor(node("tester"));
  await page.standStill();
});
afterAll(async () => {
  await app?.stop();
  await repo?.remove();
});

test("a developer is copied with its lines and its column, moved, and undone", async () => {
  await page.click(`${node("developer")} .agent`);
  expect(await page.evaluate("location.hash")).toBe("#/orchestrator/configuration/team-definition-1/developer");
  await page.press("c", "Control");
  await page.press("v", "Control");
  await page.waitFor(node("developer-3"), "Developer 3");
  expect(await count("main [data-link]")).toBe(7);
  await page.waitFor("main .editor aside h3", "Developer 3");
  expect(await count("main [role=group][aria-label='In development'] input:checked")).toBe(3);
  await page.press("ArrowDown");
  await page.press("z", "Control");
  await page.press("z", "Control");
  await page.waitUntilGone(node("developer-3"));
  expect(await count("main .editor button.primary[disabled]")).toBe(1);
  await page.press("y", "Control");
  await page.waitFor(node("developer-3"));
  await save();
  expect((await planOf(definition)).places.map(({ key }) => key)).toEqual(["project-manager", "developer", "developer-2", "tester", "developer-3"]);
  expect(await findUnreadable(page)).toEqual([]);
});

test("a line is drawn by dragging, and one that there is already is refused with the reason", async () => {
  await page.click("main button[aria-label='Show all']");
  await page.standStill();
  await page.holdMouse(`${node("project-manager")} .out`);
  await page.moveMouse(`${node("developer")} .in`);
  await page.waitFor("main .reason", "There is a line already");
  await page.moveMouse(`${node("tester")} .in`);
  await page.waitUntilGone("main .reason");
  await page.letGoOfMouse();
  await page.waitFor(`main [data-link="project-manager>tester"]`);
  await page.click("main button[aria-label=Undo]");
  await page.waitUntilGone(`main [data-link="project-manager>tester"]`);
});

test("a new agent is offered a column, whose name and place can be changed", async () => {
  await page.choose("main select[aria-label='Add an agent']", "Tester");
  await page.waitFor("main .editor aside h3", "Tester 2");
  await page.waitFor("main .editor aside", "It has no column");
  // It covers none of the others.
  const overlaps = `(() => { const boxes = [...document.querySelectorAll("main [data-node]")].map((node) => node.getBoundingClientRect()); const added = document.querySelector('${node("tester-2")}').getBoundingClientRect(); return boxes.filter((box) => box.left < added.right && added.left < box.right && box.top < added.bottom && added.top < box.bottom).length; })()`;
  expect(await page.evaluate(overlaps)).toBe(1);
  await page.click("main .editor aside button", "Give it a column of its own");
  await page.waitFor("main .columns [role=group][aria-label=Tester]");
  await page.type("main .columns [role=group][aria-label=Tester] input", "Review");
  await page.click("main .columns [role=group][aria-label=Review] button[aria-label='Move to the left']");
  await save();
  const { columns } = await planOf(definition);
  expect(columns.map(({ name }) => name)).toEqual(["Pending", "Ready", "In development", "Review", "Testing", "For approval", "Done"]);
  expect(columns[3]!.places).toEqual(["tester-2"]);
});

test("what would keep a team from going on is said, and cannot be saved", async () => {
  await page.click(`${node("project-manager")} .agent`);
  await page.press("Delete");
  await page.waitFor("main .problems li", "Draw a line from you");
  expect(await count("main .editor button.primary[disabled]")).toBe(1);
  await page.click("main button[aria-label=Undo]");
  await page.waitUntilGone("main .problems");
});

test("the team that works keeps its plan until somebody updates it", async () => {
  await page.goTo(`${app.address}/#/orchestrator/teams/team-1:graph`);
  await page.waitFor("main .notice", "Its definition has been changed");
  expect(await count("main .graph .node")).toBe(5);
  await page.click("main .notice button", "Update the team");
  await page.waitFor("main .graph .node", "Developer 3");
  await page.waitUntilGone("main .notice");
  expect(await count("main .graph .node")).toBe(7);
  await page.click("main .definition");
  await page.waitFor(node("developer-3"));
});

test("a team is made from nothing", async () => {
  await page.click("main .lists button", "New team");
  await page.waitUntilGone(node("tester"));
  await page.type("main .editor .name", "Only one");
  // As the list on the left does it, since a test cannot drag from there.
  await page.evaluate(`(() => {
    const data = new DataTransfer();
    [...document.querySelectorAll("main .lists .entry")].find((entry) => entry.textContent.includes("Developer")).dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: data }));
    const { left, top } = document.querySelector("main .canvas").getBoundingClientRect();
    document.querySelector("main .canvas").dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data, clientX: left + 620, clientY: top + 200 }));
  })()`);
  await page.waitFor(node("developer"));
  await page.click("main .editor aside button", "Give it a column of its own");
  // With the keyboard, one end after the other.
  await page.evaluate(`document.querySelector('${node("person")} .out').focus()`);
  await page.press("Enter");
  await page.evaluate(`document.querySelector('${node("developer")} .in').focus()`);
  await page.press("Enter");
  await page.waitFor(`main [data-link="person>developer"]`);
  await page.click("main .editor button", "Save");
  await page.waitFor("main .entry.selected", "Only one");
  expect((await planOf("orchestrator/team-definition-3")).lines).toEqual([{ from: "person", to: "developer" }]);
});
