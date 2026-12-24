import { expect, test } from "bun:test";
import type { ConfigDefinition } from "@f1/sdk";
import { colorText, colorValue } from "../src/ui/color.ts";
import { changesOf, checkConfigValue, configRowsOf, shownValueOf, valueFromText } from "../src/ui/configuration.ts";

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
    ["enabled", "checkbox"],
    ["mode", "choice"],
    ["room", "text"],
    ["token", "text"],
    ["transition", "number"],
  ]);
  const transition = rows.find((row) => row.name === "transition");
  expect(transition).toMatchObject({ unit: "s", min: 0, max: 10, description: "Seconds to fade", defaultValue: 1 });
  expect(rows.find((row) => row.name === "mode")?.choices).toEqual(["eco", "comfort"]);
});

test("a row shows the value that is set, and the default when nothing is set", () => {
  const rows = configRowsOf(fields, { room: "kitchen" });
  expect(shownValueOf(rows.find((row) => row.name === "room")!)).toBe("kitchen");
  expect(shownValueOf(rows.find((row) => row.name === "transition")!)).toBe(1);
});

test("a secret text shows only whether it is set, and never its value", () => {
  const set = configRowsOf(fields, { token: { set: true } });
  expect(set.find((row) => row.name === "token")).toMatchObject({ secret: true, isSet: true });
  expect(shownValueOf(set.find((row) => row.name === "token")!)).toBe("set");
  const unset = configRowsOf(fields, {});
  expect(shownValueOf(unset.find((row) => row.name === "token")!)).toBe("not set");
});

test("the checks of the type are made before a value is sent: a number between its minimum and maximum", () => {
  const transition = configRowsOf(fields, undefined).find((row) => row.name === "transition")!;
  expect(checkConfigValue(transition, 5)).toBeUndefined();
  expect(checkConfigValue(transition, 11)).toContain("11");
  expect(checkConfigValue(transition, -1)).toBeDefined();
  expect(checkConfigValue(transition, "fast")).toBeDefined();
});

test("a choice is checked against the choices of its type", () => {
  const mode = configRowsOf(fields, undefined).find((row) => row.name === "mode")!;
  expect(checkConfigValue(mode, "eco")).toBeUndefined();
  expect(checkConfigValue(mode, "turbo")).toBeDefined();
});

test("a value that passes the checks is still allowed, since only the owner can judge the rest", () => {
  const room = configRowsOf(fields, undefined).find((row) => row.name === "room")!;
  expect(checkConfigValue(room, "anything the owner may decide")).toBeUndefined();
});

test("text from a control becomes a number when it is one, and is otherwise kept for the check to refuse", () => {
  const transition = configRowsOf(fields, undefined).find((row) => row.name === "transition")!;
  expect(valueFromText(transition, " 2.5 ")).toBe(2.5);
  expect(valueFromText(transition, "fast")).toBe("fast");
  expect(checkConfigValue(transition, valueFromText(transition, "fast"))).toBeDefined();
});

test("a save sends the drafted values as one configuration, and a secret draft that is left empty is not sent", () => {
  const rows = configRowsOf(fields, { token: { set: true } });
  expect(changesOf(rows, { transition: 3, room: "hall", token: "" })).toEqual({
    changes: { transition: 3, room: "hall" },
    problems: {},
  });
  expect(changesOf(rows, { token: "new-secret" }).changes).toEqual({ token: "new-secret" });
});

test("a value that does not fit its type holds back the whole save, and names the problem next to its field", () => {
  const rows = configRowsOf(fields, undefined);
  const result = changesOf(rows, { transition: 99, room: "hall" });
  expect(result.changes).toEqual({});
  expect(Object.keys(result.problems)).toEqual(["transition"]);
  expect(result.problems.transition).toContain("99");
});

test("a colour has a control of its own, which writes it as the page does", () => {
  const [row] = configRowsOf({ glow: { valueType: "rgb-color@1" } }, { glow: { red: 255, green: 0, blue: 10 } });
  expect(row!.control).toBe("color");
  expect(colorText(row!.value)).toBe("#ff000a");
  expect(colorText(undefined)).toBeUndefined();
  expect(colorValue("#ff000a")).toEqual({ red: 255, green: 0, blue: 10 });
});

test("a number has the step of its type", () => {
  expect(configRowsOf({ offset: { valueType: { type: "number@1", step: 0.5 } } }, undefined)[0]!.step).toBe(0.5);
});
