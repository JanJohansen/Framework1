import { expect, test } from "bun:test";
import { overviewOf, type ListedFlow } from "../src/ui/use-flows.ts";

// What the page shows when no flow is open.
const flow = (name: string, status: ListedFlow["status"]): ListedFlow => ({ id: `flow/${name}`, name, status, isDisabled: status === "Disabled", hasDraft: false, draftVersion: 0 });

test("the flows that have stopped come first, and those that do nothing on purpose come last", () => {
  const flows = [flow("Night", "Disabled"), flow("Kitchen", "Runs"), flow("Sketch", "Not deployed"), flow("Heating", "Stopped"), flow("Attic", "Runs")];
  expect(overviewOf(flows).map(({ name }) => name)).toEqual(["Heating", "Attic", "Kitchen", "Sketch", "Night"]);
});
