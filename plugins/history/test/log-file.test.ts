import { expect, test } from "bun:test";
import type { HistoryEntry } from "@f1/sdk";
import { drawnOutput, logOf } from "../src/ui/drawing.ts";
import { csvOf, fileNameOf, jsonLinesOf } from "../src/ui/log-file.ts";

const start = Date.UTC(2026, 11, 26, 9);
const logWith = (entries: HistoryEntry[], { isEvent = false, choices = [] as object[], objectName = "Hall, lamp" } = {}) => {
  const to = start + 100_000;
  const facts = { label: "Mode", isEvent, valueType: { type: "enum@1", choices } };
  return logOf([drawnOutput({ address: "hue/a:outputs.mode", objectName, facts, place: 0, history: { entries }, known: { from: start, to } }, start, to)], start);
};

test("JSON Lines has one object for each line of the log, with the value as F1 has it", () => {
  const log = logWith([{ ts: start + 1000, value: "eco" }, { ts: start + 2500, value: "boost" }], { choices: [{ value: "eco", name: "Economy" }] });
  const text = jsonLinesOf(log);
  expect(text.endsWith("\n")).toBe(true);
  expect(text.trimEnd().split("\n").map((line) => JSON.parse(line))).toEqual([
    { time: "2026-12-26T09:00:02.500Z", object: "Hall, lamp", port: "Mode", address: "hue/a:outputs.mode", value: "boost" },
    { time: "2026-12-26T09:00:01.000Z", object: "Hall, lamp", port: "Mode", address: "hue/a:outputs.mode", value: "eco" },
  ]);
});

test("several events that are summed up have a count and when they ended, and an event without data still has a value", () => {
  const log = logWith([{ ts: start, until: start + 5000, known: 5000, count: 7 }, { ts: start + 9000, value: null }], { isEvent: true });
  expect(jsonLinesOf(log).trimEnd().split("\n").map((line) => JSON.parse(line))).toMatchObject([{ value: null }, { until: "2026-12-26T09:00:05.000Z", count: 7 }]);
  expect(csvOf(log).split("\r\n")[2]).toBe('2026-12-26T09:00:00.000Z,2026-12-26T09:00:05.000Z,"Hall, lamp",Mode,hue/a:outputs.mode,7 times');
});

test("CSV has the words of the page, and quotes what would break a row", () => {
  const log = logWith([{ ts: start + 1000, value: "eco" }, { ts: start + 2000, value: 'say "hi"\nthere' }], { choices: [{ value: "eco", name: "Economy" }] });
  expect(csvOf(log)).toBe(
    ["\uFEFFTime,Until,Object,Port,Address,Value", '2026-12-26T09:00:02.000Z,,"Hall, lamp",Mode,hue/a:outputs.mode,"say ""hi""\nthere"', '2026-12-26T09:00:01.000Z,,"Hall, lamp",Mode,hue/a:outputs.mode,Economy', ""].join("\r\n"),
  );
});

test("a text that a spreadsheet would run as a formula is only a text in CSV", () => {
  const log = logWith([{ ts: start + 1000, value: "=1+1" }, { ts: start + 2000, value: "@home" }, { ts: start + 3000, value: "-5" }], { objectName: "+Lamp" });
  const values = csvOf(log).trimEnd().split("\r\n").slice(1).map((line) => line.split(","));
  expect(values.map((row) => row.at(-1))).toEqual(["-5", "'@home", "'=1+1"]);
  expect(values[0]![2]).toBe("'+Lamp");
});

test("the name of the file says which period it is", () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 5).getTime();
  expect(fileNameOf(at(25, 9), at(26, 14), "csv")).toBe("F1 log 2026-12-25 09.05 to 2026-12-26 14.05.csv");
});

test("numbers are numbers in both, without a unit in the same cell, and what is summed up has its lowest and highest", () => {
  const to = start + 100_000;
  const facts = { label: "Power", isEvent: false, valueType: { type: "number@1", unit: "W" } };
  const entries: HistoryEntry[] = [{ ts: start + 1000, value: 5.12345 }, { ts: start + 2000, until: start + 5000, known: 3000, count: 4, average: 7, min: 2, max: 9 }];
  const log = logOf([drawnOutput({ address: "hue/a:outputs.power", objectName: "Lamp", facts, place: 0, history: { entries }, known: { from: start, to } }, start, to)], start, true);
  expect(csvOf(log)).toBe(
    ["\uFEFFTime,Until,Object,Port,Address,Value,Unit,Lowest,Highest", "2026-12-26T09:00:02.000Z,2026-12-26T09:00:05.000Z,Lamp,Power,hue/a:outputs.power,7,W,2,9", "2026-12-26T09:00:01.000Z,,Lamp,Power,hue/a:outputs.power,5.12345,W,,", ""].join("\r\n"),
  );
  const [summedUp, single] = jsonLinesOf(log).trimEnd().split("\n").map((line) => JSON.parse(line));
  expect(summedUp).toEqual({ time: "2026-12-26T09:00:02.000Z", object: "Lamp", port: "Power", address: "hue/a:outputs.power", until: "2026-12-26T09:00:05.000Z", average: 7, min: 2, max: 9, unit: "W" });
  expect(single).toMatchObject({ value: 5.12345, unit: "W" });
});
