import { expect, test } from "bun:test";
import { choicesOf, numberFrom, numberOptionsOf, sliderOf } from "../src/controls/value-type-options.ts";

test("a number has the limits, the step and the unit of its type", () => {
  expect(numberOptionsOf({ type: "number@1", min: 0, max: 10, step: 0.5, unit: "s" })).toEqual({ min: 0, max: 10, step: 0.5, unit: "s" });
  expect(numberOptionsOf("number@1")).toEqual({});
});

test("a slider fits a number with both limits, unless there are too many steps between them", () => {
  expect(sliderOf({ min: 0, max: 100 })).toEqual({ min: 0, max: 100, step: 1 });
  expect(sliderOf({ min: 0 })).toBeUndefined();
  expect(sliderOf({ min: 0, max: 86_400 })).toBeUndefined();
  expect(sliderOf({ min: 0, max: 86_400, step: 60 })).toEqual({ min: 0, max: 86_400, step: 60 });
});

test("a slider without a step has one that is fine enough for how far it goes, and for its limits", () => {
  expect(sliderOf({ min: 0.1, max: 3 })?.step).toBe(0.1);
  expect(sliderOf({ min: 0, max: 1 })?.step).toBe(0.01);
  expect(sliderOf({ min: 5, max: 30 })?.step).toBe(1);
  expect(sliderOf({ min: 0.5, max: 100 })?.step).toBe(0.1);
});

test("a choice has the values of its type, in their order", () => {
  expect(choicesOf({ type: "enum@1", choices: [{ value: "eco", name: "Low" }, { value: "comfort" }] })).toEqual([{ value: "eco", name: "Low" }, { value: "comfort" }]);
  expect(choicesOf("string@1")).toEqual([]);
});

test("a typed text becomes a number when it is one, and is otherwise kept for the check to refuse", () => {
  expect(numberFrom(" 2.5 ")).toBe(2.5);
  expect(numberFrom("fast")).toBe("fast");
  expect(numberFrom("")).toBe("");
});
