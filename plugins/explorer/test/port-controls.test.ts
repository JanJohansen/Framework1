import { expect, test } from "bun:test";
import { callControlsOf, givenOf, inputControlsOf } from "../src/ui/port-controls.ts";

test("an input has a control that fits its type, with the value it has now", () => {
  const rows = inputControlsOf({ on: { valueType: "boolean@1" }, brightness: { valueType: { type: "number@1", min: 0, max: 100, unit: "%" } } }, { on: { value: true } });
  expect(rows.map((row) => [row.name, row.control, row.value])).toEqual([
    ["on", "checkbox", true],
    ["brightness", "number", undefined],
  ]);
});

test("a call has a field for each argument, and says which of them can be left out", () => {
  const call = callControlsOf({ arguments: { name: { valueType: "string@1" }, times: { valueType: "number@1", optional: true } } });
  expect(call.rows.map((row) => row.name)).toEqual(["name", "times"]);
  expect(call.optional).toEqual(["times"]);
});

test("nothing is sent by a control that has not been used, and an optional argument may be left out", () => {
  const call = callControlsOf({ arguments: { name: { valueType: "string@1" }, times: { valueType: "number@1", optional: true } } });
  expect(givenOf(call.rows, {}, call.optional)).toEqual({ given: {}, problems: { name: "is required" } });
  expect(givenOf(call.rows, { name: "hall" }, call.optional)).toEqual({ given: { name: "hall" }, problems: {} });
});

test("an argument that does not fit its type holds back the call, and the problem is named by its field", () => {
  const call = callControlsOf({ arguments: { times: { valueType: { type: "number@1", max: 3 } } } });
  const result = givenOf(call.rows, { times: 9 }, call.optional);
  expect(result.given).toEqual({});
  expect(Object.keys(result.problems)).toEqual(["times"]);
});

test("a call without arguments has no fields and sends nothing", () => {
  expect(callControlsOf({})).toEqual({ rows: [], optional: [] });
});

test("the inputs keep the order that the object declares them in, since that is how it says what matters most", () => {
  const rows = inputControlsOf({ on: { valueType: "boolean@1" }, brightness: { valueType: "number@1" } }, {});
  expect(rows.map(({ name }) => name)).toEqual(["on", "brightness"]);
});
