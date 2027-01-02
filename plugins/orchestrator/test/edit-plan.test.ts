import { expect, test } from "bun:test";
import { usualPlans } from "../src/plugin-server/usual-team.ts";
import { problemsIn } from "../src/types/team-plan.ts";
import { addAgent, addColumn, arranged, copyAgents, emptyPlan, giveColumn, link, lineKey, moveAgents, moveColumn, removeColumn, removeParts, setWorker, whyNoLine, withPlaces } from "../src/ui/edit-plan.ts";

const plan = withPlaces(usualPlans({ manager: "manager", developer: "developer", tester: "tester" })[0]!.plan);
const linesOf = ({ lines }: typeof plan) => lines.map(lineKey);
const names = (id: string) => id;

test("agents that nobody has placed are put where the graph has them, and the others stay", () => {
  expect(plan.personAt).toEqual({ x: 0, y: 60 });
  expect(plan.places.map(({ key, at }) => [key, at])).toEqual([["project-manager", { x: 300, y: 60 }], ["developer", { x: 600, y: 0 }], ["developer-2", { x: 600, y: 120 }], ["tester", { x: 900, y: 60 }]]);
  const moved = moveAgents(plan, new Set(["tester", "person"]), 33, -48);
  expect([moved.places[3]!.at, moved.personAt]).toEqual([{ x: 940, y: 20 }, { x: 40, y: 20 }]);
  expect(withPlaces(moved)).toEqual(moved);
  expect(arranged(moved)).toEqual(plan);
});

test("a copy gets the same lines and columns, but not the user requests", () => {
  const { plan: more, keys } = copyAgents(plan, new Set(["developer"]), 40);
  expect(keys).toEqual(["developer-3"]);
  expect(more.places.at(-1)).toEqual({ key: "developer-3", definition: "developer", at: { x: 640, y: 40 } });
  expect(linesOf(more)).toEqual([...linesOf(plan), "project-manager>developer-3", "developer-3>tester"]);
  expect(more.columns[2]!.places).toEqual(["developer", "developer-2", "developer-3"]);
  // Two that are copied together have the line between them, and not those to each other's first ones.
  const both = copyAgents(plan, new Set(["project-manager", "developer"]), 40).plan;
  expect(linesOf(both).slice(5)).toEqual(["project-manager-2>developer-3", "project-manager-2>developer-2", "developer-3>tester"]);
  expect(problemsIn(more, names)).toEqual([]);
});

test("what is removed takes its lines and its work with it, and the person stays", () => {
  const less = removeParts(plan, new Set(["person", "developer", "developer-2>tester"]));
  expect(less.places.map(({ key }) => key)).toEqual(["project-manager", "developer-2", "tester"]);
  expect(linesOf(less)).toEqual(["person>project-manager", "project-manager>developer-2"]);
  expect(less.columns[2]!.places).toEqual(["developer-2"]);
});

test("a line that makes no sense is refused with the reason, and one from the person replaces the one before", () => {
  expect(whyNoLine(plan, "tester", "tester")).toBe("An agent cannot give work to itself");
  expect(whyNoLine(plan, "developer", "tester")).toBe("There is a line already");
  expect(whyNoLine(plan, "tester", "developer")).toBeUndefined();
  expect(linesOf(link(plan, "person", "tester"))).toEqual([...linesOf(plan).slice(1), "person>tester"]);
});

test("a team is made from nothing", () => {
  const { plan: one, key } = addAgent(emptyPlan, "definition-7", "Software developer", { x: 205, y: 11 });
  expect([key, one.places]).toEqual(["software-developer", [{ key, definition: "definition-7", at: { x: 200, y: 20 } }]]);
  expect(problemsIn(one, names)).toHaveLength(2);
  const ready = link(giveColumn(one, key, "Software developer"), "person", key);
  expect(ready.columns.map(({ name, places }) => [name, places])).toEqual([["Pending", undefined], ["Ready", undefined], ["Software developer", [key]], ["For approval", undefined], ["Done", undefined]]);
  expect(problemsIn(ready, names)).toEqual([]);
});

test("columns are added, moved and removed, and the last one stays the last", () => {
  const added = addColumn(plan, "work", "Review");
  expect(added.columns.map(({ key }) => key)).toEqual(["pending", "ready", "in-development", "testing", "review", "for-approval", "done"]);
  const moved = moveColumn(added, "review", -1);
  expect(moved.columns.map(({ key }) => key).slice(2, 5)).toEqual(["in-development", "review", "testing"]);
  expect(moveColumn(plan, "for-approval", 1)).toBe(plan);
  expect(moveColumn(plan, "done", -1)).toBe(plan);
  expect(removeColumn(moved, "review")).toEqual(plan);
  expect(setWorker(setWorker(plan, "testing", "developer", true), "testing", "tester", false).columns[3]!.places).toEqual(["developer"]);
});
