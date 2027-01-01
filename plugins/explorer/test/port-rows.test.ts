import { expect, test } from "bun:test";
import { groupsOf, rowsOf } from "../src/ui/port-rows.ts";

const port = (name: string, given: { label?: string; isPresent?: boolean; isEvent?: boolean; group?: string } = {}) => ({ name, label: name, isPresent: true, isEvent: false, ...given }) as never;
const shown = (ports: Partial<Record<"inputs" | "outputs" | "calls" | "events", unknown[]>>) =>
  rowsOf({ inputs: [], outputs: [], calls: [], events: [], ...ports } as never).map(({ label, input, output, call }) => [label, ...[input && "input", output && "output", call && "call"].filter(Boolean)].join(" "));

test("an input and an output with the same name share a row, and every other port has its own", () => {
  expect(shown({ inputs: [port("on"), port("effect")], outputs: [port("on"), port("signal")], calls: [port("identify")], events: [port("pressed")] })).toEqual(["on input output", "effect input", "signal output", "identify call", "pressed output"]);
});

test("ports with the same ID that the object calls something else do not share a row", () => {
  expect(shown({ inputs: [port("on", { label: "Turn on" })], outputs: [port("on", { label: "Is on" })] })).toEqual(["Turn on input", "Is on output"]);
});

test("a call has a row of its own, also when an output has its name", () => {
  expect(shown({ outputs: [port("reset")], calls: [port("reset")] })).toEqual(["reset output", "reset call"]);
});

test("what is controlled, what is only read and the settings are in groups of their own", () => {
  const groups = groupsOf(rowsOf({ inputs: [port("fade", { group: "setting" }), port("on")], outputs: [port("on"), port("signal")], calls: [port("restart", { group: "setting" })], events: [] } as never));
  expect(groups.map(({ title, rows }) => [title, ...rows.map(({ label }) => label)])).toEqual([["Control", "on"], ["Readings", "signal"], ["Settings", "fade", "restart"]]);
  expect(groupsOf([])).toEqual([]);
});

test("how well the object is reached is last, in a group of its own", () => {
  const groups = groupsOf(rowsOf({ inputs: [], outputs: [port("available", { group: "connection" }), port("fade", { group: "setting" }), port("signal")], calls: [], events: [] } as never));
  expect(groups.map(({ title }) => title)).toEqual(["Readings", "Settings", "Connection"]);
});

test("the errors are the last of the readings, and are beside the connection when nothing else is read", () => {
  const titles = (...outputs: unknown[]) => groupsOf(rowsOf({ inputs: [port("on")], outputs, calls: [], events: [] } as never)).map(({ title, rows }) => [title, ...rows.map(({ label }) => label)]);
  const [error, available] = [port("error"), port("available", { group: "connection" })];
  expect(titles(error, port("signal"), available)).toEqual([["Control", "on"], ["Readings", "signal", "error"], ["Connection", "available"]]);
  expect(titles(available, error)).toEqual([["Control", "on"], ["Connection", "available", "error"]]);
  expect(titles(error)).toEqual([["Control", "on"], ["Readings", "error"]]);
});

test("what the object does not have right now is last", () => {
  expect(shown({ inputs: [port("on", { isPresent: false }), port("level", { isPresent: false })], outputs: [port("on", { isPresent: false }), port("level")], calls: [port("find")] })).toEqual(["level input output", "find call", "on input output"]);
});
