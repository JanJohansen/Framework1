import { expect, test } from "bun:test";
import type { Definitions } from "../src/plugin-server/definitions.ts";
import { readPlan } from "../src/plugin-server/team-definitions.ts";
import { usualPlans } from "../src/plugin-server/usual-team.ts";
import type { TeamPlan } from "../src/types/own-types.ts";
import { isSamePlan, placeNames, presentPlan, problemsIn } from "../src/types/team-plan.ts";

const definitions = { get: (id: string) => (id.startsWith("definition-") ? {} : undefined) } as Definitions;
const { plan } = usualPlans({ manager: "definition-1", developer: "definition-2", tester: "definition-3" })[0]!;
const read = (changes: object) => () => readPlan({ ...plan, ...changes }, definitions);

test("the usual plans can be used", () => {
  for (const { plan } of usualPlans({ manager: "definition-1", developer: "definition-2", tester: "definition-3" })) expect(readPlan(plan, definitions)).toEqual(plan);
});

test("a plan with which a team could not go on is refused, with the reason", () => {
  const [manager, developer, second, tester] = plan.places as [TeamPlan["places"][0], TeamPlan["places"][0], TeamPlan["places"][0], TeamPlan["places"][0]];
  const [pending, ready, development, testing, approval, done] = plan.columns as [TeamPlan["columns"][0], TeamPlan["columns"][0], TeamPlan["columns"][0], TeamPlan["columns"][0], TeamPlan["columns"][0], TeamPlan["columns"][0]];
  expect(() => readPlan(undefined, definitions)).toThrow("A plan has places");
  expect(read({ places: [manager, developer, second, { ...tester, definition: "gone" }] })).toThrow("tester has no agent definition");
  expect(read({ places: [manager, developer, developer, tester] })).toThrow("used once: developer");
  expect(read({ lines: [...plan.lines, { from: "tester", to: "nobody" }] })).toThrow("two different places");
  expect(read({ lines: plan.lines.slice(1) })).toThrow("Draw a line from you");
  expect(read({ lines: [...plan.lines, { from: "person", to: "tester" }] })).toThrow("Only one line begins at the person");
  expect(read({ columns: [pending, ready, { ...development, places: ["nobody"] }, approval, done] })).toThrow("not in the team");
  expect(read({ columns: [pending, ready, { ...development, places: [] }, approval, done] })).toThrow("Nobody works in the column “In development”");
  expect(read({ columns: [pending, ready, development, testing, approval] })).toThrow("ends with the only column");
  expect(read({ columns: [pending, ready, development, approval, testing, done] })).toThrow("Approving comes after all work");
  // A task of a user request can be for whoever is free.
  expect(read({ lines: plan.lines.filter(({ to }) => to !== "developer-2") })).toThrow("has no line to definition-2 2, who works in the first column");
});

test("where agents are drawn is kept, and is no difference between two plans", () => {
  const drawn = { ...plan, personAt: { x: 20, y: 40 }, places: plan.places.map((place, index) => ({ ...place, at: { x: index * 200, y: 0 } })) };
  expect(readPlan(drawn, definitions)).toEqual(drawn);
  expect(readPlan({ ...plan, personAt: { x: "far", y: 0 } }, definitions)).toEqual(plan);
  expect(isSamePlan(plan, drawn)).toBe(true);
  expect(isSamePlan(plan, { ...plan, lines: plan.lines.slice(1) })).toBe(false);
});

test("agents of the same definition are numbered, and all that is wrong is told at once", () => {
  expect([...placeNames(plan, (id) => ({ "definition-1": "Manager", "definition-2": "Developer", "definition-3": "Tester" })[id]).values()]).toEqual(["Manager", "Developer 1", "Developer 2", "Tester"]);
  expect(problemsIn({ places: [], lines: [], columns: [] }, () => undefined)).toHaveLength(3);
});

test("a plan from before each agent had a place of its own is read with the same agents", () => {
  const { plan: present, membersIn } = presentPlan({
    places: [{ key: "project-manager", definition: "definition-1", count: 1 }, { key: "developer", definition: "definition-2", count: 2 }, { key: "tester", definition: "definition-3", count: 1 }],
    lines: [{ from: "person", to: "project-manager" }, { from: "project-manager", to: "developer" }, { from: "developer", to: "tester" }],
    columns: plan.columns.map(({ places, ...column }) => ({ ...column, ...(places && { place: places[0] }) })),
  });
  expect(present).toEqual(plan);
  const members = [{ id: "a", place: "project-manager" }, { id: "b", place: "developer" }, { id: "c", place: "developer" }, { id: "d", place: "tester" }];
  expect(membersIn(members).map(({ place }) => place)).toEqual(["project-manager", "developer", "developer-2", "tester"]);
  expect(presentPlan(plan).plan).toEqual(plan);
});
