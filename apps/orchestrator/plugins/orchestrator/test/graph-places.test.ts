import { expect, test } from "bun:test";
import { usualPlans } from "../src/plugin-server/usual-team.ts";
import { linesIn, placesIn } from "../src/ui/graph-places.ts";

const { plan } = usualPlans({ manager: "definition-1", developer: "definition-2", tester: "definition-3" })[0]!;
const members = [{ id: "pm", place: "project-manager" }, { id: "dev1", place: "developer" }, { id: "dev2", place: "developer-2" }, { id: "test", place: "tester" }];

test("the work goes from the person at the left to the last agents at the right", () => {
  const { nodes, steps, rows } = placesIn(plan, members);
  expect([steps, rows]).toEqual([4, 2]);
  expect(nodes.map(({ id, across, down }) => [id, Math.round(across * 3), down])).toEqual([["person", 0, 0.5], ["pm", 1, 0.5], ["dev1", 2, 0.25], ["dev2", 2, 0.75], ["test", 3, 0.5]]);
});

test("lines that go round, and places without a line, are drawn too", () => {
  const { nodes } = placesIn({ ...plan, lines: [{ from: "person", to: "developer" }, { from: "developer", to: "tester" }, { from: "tester", to: "developer" }, { from: "tester", to: "developer-2" }] }, members);
  expect(nodes.map(({ id, across }) => [id, Math.round(across * 4)])).toEqual([["person", 0], ["dev1", 1], ["test", 2], ["dev2", 3], ["pm", 4]]);
});

test("the lines are between the agents that have the places", () => {
  expect(linesIn(plan, members).map(({ from, to }) => `${from} ${to}`)).toEqual(["person pm", "pm dev1", "pm dev2", "dev1 test", "dev2 test"]);
});
