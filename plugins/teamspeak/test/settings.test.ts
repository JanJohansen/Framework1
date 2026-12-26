import { expect, test } from "bun:test";
import { readSettings } from "../src/plugin-server/settings.ts";

test("the ports have their usual values, and the login can be left out", () => {
  expect(readSettings({ address: "ts.local" })).toEqual({ address: "ts.local", serverPort: 9987, queryPort: 10011 });
  expect(readSettings({ address: " ts.local ", serverPort: 9988, queryPort: 10012, queryName: "f1", queryPassword: "secret" })).toEqual({
    address: "ts.local",
    serverPort: 9988,
    queryPort: 10012,
    login: { name: "f1", password: "secret" },
  });
  expect(readSettings({ address: "ts.local", queryName: "", queryPassword: "" }).login).toBeUndefined();
});

test("a setting that is missing or wrong is named, and never shown", () => {
  expect(() => readSettings({})).toThrow(/^The address of the TeamSpeak server is missing/);
  expect(() => readSettings({ address: "ts.local", queryPort: 1.5 })).toThrow(/^The query port is not a port/);
  expect(() => readSettings({ address: "ts.local", queryName: "f1" })).toThrow(/^The query password is missing/);
  expect(() => readSettings({ address: "ts.local", queryPassword: "secret" })).toThrow(/^The query name is missing(?!.*secret password)/);
});
