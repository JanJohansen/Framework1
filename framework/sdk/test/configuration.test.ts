import { expect, test } from "bun:test";
import { problemWithValue, type ConfigDefinition } from "@f1/protocol";
import { configChangesOf, configRowsOf, labelOf, shownConfigValue } from "../src/configuration.ts";

const fields: Record<string, ConfigDefinition> = {
  transition: { valueType: { type: "number@1", min: 0, max: 10, unit: "s" }, description: "Seconds to fade", default: 1 },
  enabled: { valueType: "boolean@1" },
  mode: { valueType: { type: "enum@1", choices: [{ value: "eco" }, { value: "comfort" }] } },
  room: { valueType: "string@1" },
  token: { valueType: "string@1", secret: true, description: "The access token" },
};

test("each field becomes a row with the control that fits its value type, sorted by name", () => {
  const rows = configRowsOf(fields, undefined);
  expect(rows.map((row) => [row.name, row.control])).toEqual([
    ["enabled", "switch"],
    ["mode", "choice"],
    ["room", "text"],
    ["token", "text"],
    ["transition", "number"],
  ]);
  const transition = rows.find((row) => row.name === "transition");
  expect(transition).toMatchObject({ unit: "s", description: "Seconds to fade" });
});

test("a row shows the value that is set, and the default when nothing is set", () => {
  const rows = configRowsOf(fields, { room: "kitchen" });
  expect(shownConfigValue(rows.find((row) => row.name === "room")!)).toBe("kitchen");
  expect(shownConfigValue(rows.find((row) => row.name === "transition")!)).toBe(1);
});

test("a secret text shows only whether it is set, and never its value", () => {
  const set = configRowsOf(fields, { token: { set: true } });
  expect(set.find((row) => row.name === "token")).toMatchObject({ secret: true, isSet: true });
  expect(shownConfigValue(set.find((row) => row.name === "token")!)).toBe("set");
  const unset = configRowsOf(fields, {});
  expect(shownConfigValue(unset.find((row) => row.name === "token")!)).toBe("not set");
});

test("the checks of the type are made before a value is sent: a number between its minimum and maximum", () => {
  const transition = configRowsOf(fields, undefined).find((row) => row.name === "transition")!;
  expect(problemWithValue(transition.valueType, 5)).toBeUndefined();
  expect(problemWithValue(transition.valueType, 11)).toContain("11");
  expect(problemWithValue(transition.valueType, -1)).toBeDefined();
  expect(problemWithValue(transition.valueType, "fast")).toBeDefined();
});

test("a choice is checked against the choices of its type", () => {
  const mode = configRowsOf(fields, undefined).find((row) => row.name === "mode")!;
  expect(problemWithValue(mode.valueType, "eco")).toBeUndefined();
  expect(problemWithValue(mode.valueType, "turbo")).toBeDefined();
});

test("a value that passes the checks is still allowed, since only the owner can judge the rest", () => {
  const room = configRowsOf(fields, undefined).find((row) => row.name === "room")!;
  expect(problemWithValue(room.valueType, "anything the owner may decide")).toBeUndefined();
});

test("a save sends the drafted values as one configuration, and a secret draft that is left empty is not sent", () => {
  const rows = configRowsOf(fields, { token: { set: true } });
  expect(configChangesOf(rows, { transition: 3, room: "hall", token: "" })).toEqual({
    changes: { transition: 3, room: "hall" },
    problems: {},
  });
  expect(configChangesOf(rows, { token: "new-secret" }).changes).toEqual({ token: "new-secret" });
});

test("a value that does not fit its type holds back the whole save, and names the problem next to its field", () => {
  const rows = configRowsOf(fields, undefined);
  const result = configChangesOf(rows, { transition: 99, room: "hall" });
  expect(result.changes).toEqual({});
  expect(Object.keys(result.problems)).toEqual(["transition"]);
  expect(result.problems.transition).toContain("99");
});

test("taking away what was set is sent as nothing, also for a secret, and is never checked", () => {
  const rows = configRowsOf({ transition: { valueType: "number@1", default: 1 }, token: { valueType: "string@1", secret: true } }, { transition: 2, token: { set: true } });
  expect(configChangesOf(rows, { transition: null, token: null })).toEqual({ changes: { transition: null, token: null }, problems: {} });
});

test("a field without a name is called after the last part of its ID, in words", () => {
  expect(["light-reading_lamp-brightness", "sensor-hall_plug_power", "light-reading_lamp-colorTemperature", "switch-hall_plug-on", "temperature"].map(labelOf)).toEqual(["Brightness", "Hall plug power", "Color temperature", "On", "Temperature"]);
});
