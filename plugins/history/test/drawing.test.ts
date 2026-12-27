import { expect, test } from "bun:test";
import type { HistoryEntry } from "@f1/sdk";
import { bandPartsOf, drawnOutput, isSummedUp, lanesOf, logOf, pathsOf, summaryOf, textAt, type OutputFacts } from "../src/ui/drawing.ts";

const drawn = (facts: Partial<OutputFacts>, entries: HistoryEntry[], place = 0, known = { from: 0, to: 100 }) =>
  drawnOutput({ address: `hue/a:outputs.o${place}`, objectName: "Lamp", facts: { label: "Out", isEvent: false, ...facts }, place, history: { entries }, known }, 0, 100);
const celsius = { valueType: { type: "number@1", unit: "°C" } };
const mode = { valueType: { type: "enum@1", choices: [{ value: "eco", name: "Economy" }, { value: "boost" }] } };

test("numbers with the same unit share a graph, and the others have a row each", () => {
  const outputs = [
    drawn(celsius, [{ ts: 0, value: 20 }, { ts: 50, value: 24 }], 0),
    drawn({ valueType: "boolean@1" }, [{ ts: 0, value: true }], 1),
    drawn({ valueType: { type: "number@1", unit: "W" } }, [{ ts: 0, value: 5 }], 2),
    drawn(celsius, [{ ts: 0, value: 18 }], 3),
    drawn({ isEvent: true }, [{ ts: 10, value: "single" }], 4),
  ];
  const lanes = lanesOf(outputs, 0, 100);
  expect(lanes.map((lane) => (lane.type === "graph" ? [lane.unit, lane.outputs.length, lane.domain] : lane.output.look))).toEqual([["°C", 2, [18, 24]], ["W", 1, [4.5, 5.5]], "band", "marks"]);
});

test("a graph is broken where nothing is known, and hatched only where none of its values is", () => {
  const first = drawn(celsius, [{ ts: 0, value: 20 }, { ts: 20, missing: true }, { ts: 60, value: 21 }]);
  const second = drawn(celsius, [{ ts: 0, value: 20 }, { ts: 40, missing: true }], 1);
  expect(pathsOf(first.spans, Number, Number)).toEqual([{ line: "M0,20L20,20L20,20" }, { line: "M60,21L100,21L100,21" }]);
  expect(lanesOf([first, second], 0, 100)[0]).toMatchObject({ unknown: [{ from: 40, to: 60 }] });
});

test("a moment says what each output was, and how close an event must be", () => {
  const temperature = drawn(celsius, [{ ts: 0, value: 20.123 }, { ts: 50, missing: true }]);
  expect([textAt(temperature, 10, 1), textAt(temperature, 60, 1)]).toEqual(["20.12 °C", "not known"]);
  expect(textAt(drawn(mode, [{ ts: 0, value: "eco" }]), 10, 1)).toBe("Economy");
  const pressed = drawn({ isEvent: true }, [{ ts: 10, value: null }, { ts: 40, until: 60, known: 20, count: 7 }]);
  expect([textAt(pressed, 12, 3), textAt(pressed, 20, 3), textAt(pressed, 50, 3)]).toEqual(["Happened", "–", "7 times"]);
});

test("the whole period is put into words", () => {
  expect(summaryOf(drawn(celsius, [{ ts: 0, value: 20 }, { ts: 50, value: 24 }]))).toBe("20 to 24 °C, ø 22");
  expect(summaryOf(drawn({ valueType: "boolean@1" }, [{ ts: 0, value: true }, { ts: 25, value: false }]))).toContain("25%");
  expect(summaryOf(drawn(mode, [{ ts: 0, value: "eco" }, { ts: 75, value: "boost" }]))).toBe("Economy 75%, and 1 other");
  expect(summaryOf(drawn({ isEvent: true }, [{ ts: 10, value: 1 }, { ts: 40, until: 60, known: 20, count: 7 }]))).toBe("8 times");
  expect(summaryOf(drawn(celsius, []))).toBe("not known");
});

test("where a band is compacted, each value has its share, in the same order everywhere", () => {
  const half = (ts: number, on: number) => ({ ts, until: ts + 50, known: 50, count: 2, durations: [{ value: false, duration: 50 - on }, { value: true, duration: on }] });
  const parts = bandPartsOf(drawn({ valueType: "boolean@1" }, [half(0, 40), half(50, 20)]));
  expect(parts.map(({ value, bottom, share }) => [value, bottom, share])).toEqual([[true, 0, 0.8], [false, 0.8, 0.2], [true, 0, 0.4], [false, 0.4, 0.6]]);
});

test("an answer about another period says nothing about what is outside it", () => {
  const early = drawn(celsius, [{ ts: 0, value: 20 }], 0, { from: 0, to: 40 });
  expect(early.spans).toEqual([{ from: 0, to: 40, value: 20 }]);
  expect(early.unknown).toEqual([{ from: 40, to: 100 }]);
});

test("the log has events and changes, but no numbers and nothing from before the period", () => {
  const outputs = [
    drawn(celsius, [{ ts: 10, value: 20 }], 0),
    drawn(mode, [{ ts: -5, value: "eco" }, { ts: 30, value: "boost" }], 1),
    drawn({ isEvent: true }, [{ ts: 20, value: "single" }, { ts: 40, value: "double" }], 2),
  ];
  expect(logOf(outputs, 0).map(({ at, text }) => [at, text])).toEqual([[40, "double"], [30, "boost"], [20, "single"]]);
});

test("it is known when changes are missing in the log, since they are only summed up", () => {
  const compacted = { ts: 0, until: 50, known: 50, count: 4, durations: [{ value: true, duration: 20 }, { value: false, duration: 30 }] };
  expect(isSummedUp(drawn({ valueType: "boolean@1" }, [compacted, { ts: 50, value: true }]))).toBe(true);
  expect(isSummedUp(drawn({ valueType: "boolean@1" }, [{ ts: 50, value: true }]))).toBe(false);
  // The log has the count of the events, and no numbers at all.
  expect(isSummedUp(drawn({ isEvent: true }, [{ ts: 0, until: 50, known: 50, count: 7 }]))).toBe(false);
  expect(isSummedUp(drawn(celsius, [{ ts: 0, until: 50, known: 50, count: 7, average: 1, min: 0, max: 2 }]))).toBe(false);
});

test("numbers are in the log when one asks for them, also those that are summed up", () => {
  const outputs = [
    drawn(celsius, [{ ts: -5, value: 19 }, { ts: 10, value: 20.123 }, { ts: 40, until: 60, known: 20, count: 7, average: 21, min: 18, max: 24 }], 0),
    drawn(mode, [{ ts: 30, value: "boost" }], 1),
  ];
  expect(logOf(outputs, 0).map(({ text }) => text)).toEqual(["boost"]);
  const log = logOf(outputs, 0, true);
  expect(log.map(({ at, until, text }) => [at, until, text])).toEqual([[40, 60, "ø 21 °C, 18 to 24"], [30, undefined, "boost"], [10, undefined, "20.123 °C"]]);
  expect(log[0]!.numbers).toEqual({ average: 21, min: 18, max: 24 });
});
