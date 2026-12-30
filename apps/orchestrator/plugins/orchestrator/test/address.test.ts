import { expect, test } from "bun:test";
import { placeIn } from "../src/ui/address.ts";

test("the address says which part is open and what is selected in it", () => {
  expect(placeIn("teams/orchestrator/team-1")).toEqual({ part: "teams", rest: "orchestrator/team-1" });
  expect(placeIn("agents/member-3")).toEqual({ part: "agents", rest: "member-3" });
  expect(placeIn("debugger")).toEqual({ part: "debugger" });
});

test("an address that cannot be understood leads to the overview", () => {
  for (const path of [undefined, "", "nothing", "nothing/teams"]) expect(placeIn(path)).toEqual({ part: "overview" });
});
