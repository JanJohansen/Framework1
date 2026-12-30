import { expect, test } from "bun:test";
import { agentPath, agentPlaceIn, debuggerPath, debuggerPlaceIn, placeIn, teamPath, teamPlaceIn } from "../src/ui/address.ts";

test("the address says which part is open and what is selected in it", () => {
  expect(placeIn("teams/orchestrator/team-1")).toEqual({ part: "teams", rest: "orchestrator/team-1" });
  expect(placeIn("agents/member-3")).toEqual({ part: "agents", rest: "member-3" });
  expect(placeIn("debugger")).toEqual({ part: "debugger" });
});

test("an address that cannot be understood leads to the overview", () => {
  for (const path of [undefined, "", "nothing", "nothing/teams"]) expect(placeIn(path)).toEqual({ part: "overview" });
});

test("the address of the debugger has the entry and the types that are shown", () => {
  for (const place of [{ types: ["message", "request", "tool", "question"] }, { entry: 12, types: ["message", "request", "tool", "question"] }, { entry: 12, types: ["message", "tool"] }, { types: ["question"] }, { types: [] }] as const) {
    const { part, rest } = placeIn(debuggerPath(place));
    expect(part).toBe("debugger");
    expect(debuggerPlaceIn(rest)).toEqual(place as never);
  }
  expect(debuggerPath({ entry: 12, types: ["message", "tool"] })).toBe("debugger/12:show=message-tool");
});

test("the address of an agent can have an entry", () => {
  expect(agentPlaceIn(placeIn(agentPath("member-3", 12)).rest)).toEqual({ key: "member-3", entry: 12 });
  expect(agentPlaceIn(placeIn(agentPath("member-3")).rest)).toEqual({ key: "member-3" });
  expect(agentPlaceIn(undefined)).toEqual({});
});

test("the address of a team has what is selected, and whether the board or the graph is seen", () => {
  expect(teamPath("team-1")).toBe("teams/team-1");
  expect(teamPath("team-1", { selected: "task-3" })).toBe("teams/team-1/task-3");
  for (const place of [{ view: "graph" }, { selected: "task-3", view: "board" }, { selected: "member-2", entry: 12, view: "graph" }] as const) {
    expect(teamPlaceIn(placeIn(teamPath("team-1", place)).rest)).toEqual({ team: "team-1", ...place });
  }
  for (const nothing of ["new", undefined]) expect(teamPlaceIn(nothing)).toEqual({ view: "board" });
});
