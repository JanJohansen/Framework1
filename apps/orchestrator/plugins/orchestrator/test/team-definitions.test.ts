import { expect, test } from "bun:test";
import type { Definitions } from "../src/plugin-server/definitions.ts";
import { readPlan } from "../src/plugin-server/team-definitions.ts";
import { usualPlans } from "../src/plugin-server/usual-team.ts";
import type { TeamPlan } from "../src/types/own-types.ts";

const definitions = { get: (id: string) => (id.startsWith("definition-") ? {} : undefined) } as Definitions;
const { plan } = usualPlans({ manager: "definition-1", developer: "definition-2", tester: "definition-3" })[0]!;
const read = (changes: object) => () => readPlan({ ...plan, ...changes }, definitions);

test("the usual plans can be used", () => {
  for (const { plan } of usualPlans({ manager: "definition-1", developer: "definition-2", tester: "definition-3" })) expect(readPlan(plan, definitions)).toEqual(plan);
});

test("a plan with which a team could not go on is refused, with the reason", () => {
  const [manager, developer, tester] = plan.places as [TeamPlan["places"][0], TeamPlan["places"][0], TeamPlan["places"][0]];
  const [pending, ready, development, testing, approval, done] = plan.columns as [TeamPlan["columns"][0], TeamPlan["columns"][0], TeamPlan["columns"][0], TeamPlan["columns"][0], TeamPlan["columns"][0], TeamPlan["columns"][0]];
  expect(() => readPlan(undefined, definitions)).toThrow("A plan has places");
  expect(read({ places: [manager, developer, { ...tester, definition: "gone" }] })).toThrow("tester has no agent definition");
  expect(read({ places: [manager, tester, { ...developer, count: 0 }] })).toThrow("between 1 and 10");
  expect(read({ places: [manager, developer, developer, tester] })).toThrow("used once: developer");
  expect(read({ lines: [...plan.lines, { from: "tester", to: "nobody" }] })).toThrow("two different places");
  expect(read({ lines: plan.lines.slice(1) })).toThrow("begins at the person");
  expect(read({ columns: [pending, ready, { ...development, place: "nobody" }, approval, done] })).toThrow("Nobody works in the column In development");
  expect(read({ columns: [pending, ready, development, testing, approval] })).toThrow("ends with the only one");
  expect(read({ columns: [pending, ready, development, approval, testing, done] })).toThrow("approving after all work");
  // Its user requests would never become tasks.
  expect(read({ lines: [plan.lines[0], plan.lines[2]] })).toThrow("may not give work to those in the column In development");
});
