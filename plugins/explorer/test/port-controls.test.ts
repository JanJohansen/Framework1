import { expect, test } from "bun:test";
import { callControlsOf, givenOf, inputControlsOf } from "../src/ui/port-controls.ts";

test("an input has a control that fits its type, with the value it has now", () => {
  const rows = inputControlsOf({ on: { valueType: "boolean@1" }, brightness: { valueType: { type: "number@1", min: 0, max: 100, unit: "%" } } }, { on: { value: true } });
  expect(rows.map((row) => [row.name, row.control, row.value])).toEqual([
    ["on", "switch", true],
    ["brightness", "number", undefined],
  ]);
});

const on = { on: { valueType: "boolean@1", name: "Power" } } as const;
const shown = (asked: object, actual?: object) => inputControlsOf(on, { on: asked }, actual && { on: actual })[0]!.value;

test("an input that nobody has set shows how the object is", () => {
  expect(shown({}, { value: true, ts: 5 })).toBe(true);
  expect(shown({}, {})).toBeUndefined();
  expect(shown({})).toBeUndefined();
});

test("an input that was set shows what was asked for, until the object has changed after that", () => {
  expect(shown({ value: true, ts: 10 }, { value: false, ts: 5 })).toBe(true);
  expect(shown({ value: true, ts: 10 }, { value: false, ts: 15 })).toBe(false);
  expect(shown({ value: true, ts: 10 }, { ts: 15 })).toBe(true);
});

test("what was asked for is told apart from how the object is, until the object has answered", () => {
  const asked = (input: object, output?: object) => inputControlsOf({ level: { valueType: { type: "number@1", min: 0, max: 255 } } }, { level: input }, output && { level: output })[0]!.asked;
  expect(asked({ value: 200, ts: 10 }, { value: 50, ts: 5 })).toBe(200);
  expect(asked({ value: 200, ts: 10 }, { value: 50, ts: 15 })).toBeUndefined();
  expect(asked({ value: 200, ts: 10 }, { value: 200, ts: 5 })).toBeUndefined();
  // A lamp that has only 255 levels comes as near as it can.
  expect(asked({ value: 200, ts: 10 }, { value: 199.2, ts: 5 })).toBeUndefined();
  expect(asked({ value: 200, ts: 10 })).toBeUndefined();
  expect(asked({}, { value: 50, ts: 5 })).toBeUndefined();
});

test("an output with the same name that has values of another type says nothing about the input", () => {
  expect(shown({}, { value: "bright", ts: 5 })).toBeUndefined();
});

test("a control has the name of its input, and cannot be used while the object does not have the input", () => {
  expect(inputControlsOf(on, { on: {} })[0]).toMatchObject({ label: "Power", isPresent: true });
  expect(inputControlsOf(on, {})[0]).toMatchObject({ label: "Power", isPresent: false });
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
