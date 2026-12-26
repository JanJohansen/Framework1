import { expect, test } from "bun:test";
import { escaped, readItems, readProblem } from "../src/plugin-server/query-text.ts";
import { readSettings } from "../src/plugin-server/settings.ts";

test("every text comes out as it went in, whatever is in it", () => {
  for (const text of ["Anna", "Anna & Bo", "a|b", "a/b\\c", "\\s", "[cspacer]", "Åse = 1", "two\nlines\tand a tab"]) {
    expect(escaped(text)).not.toMatch(/[ |\n\t]/);
    expect(readItems(`name=${escaped(text)}`)).toEqual([{ name: text }]);
  }
});

test("a list has its items between lines, and what has no value is an empty text", () => {
  expect(readItems("cid=1 channel_topic|cid=2 channel_topic=Hello\\sthere=")).toEqual([
    { cid: "1", channel_topic: "" },
    { cid: "2", channel_topic: "Hello there=" },
  ]);
  expect(readItems("")).toEqual([]);
});

test("the last line of an answer says whether it went well", () => {
  expect(readProblem("error id=0 msg=ok")).toBeUndefined();
  expect(readProblem("error id=2568 msg=insufficient\\sclient\\spermissions failed_permid=25")).toEqual({ id: 2568, text: "insufficient client permissions" });
});

test("the ports have their usual values, and the login can be left out", () => {
  expect(readSettings({ TEAMSPEAK_ADDRESS: "ts.local" })).toEqual({ address: "ts.local", serverPort: 9987, queryPort: 10011 });
  expect(readSettings({ TEAMSPEAK_ADDRESS: " ts.local ", TEAMSPEAK_SERVER_PORT: "9988", TEAMSPEAK_QUERY_PORT: "10012", TEAMSPEAK_QUERY_NAME: "f1", TEAMSPEAK_QUERY_PASSWORD: "secret" })).toEqual({
    address: "ts.local",
    serverPort: 9988,
    queryPort: 10012,
    login: { name: "f1", password: "secret" },
  });
  expect(readSettings({ TEAMSPEAK_ADDRESS: "ts.local", TEAMSPEAK_QUERY_NAME: "", TEAMSPEAK_QUERY_PASSWORD: "" }).login).toBeUndefined();
});

test("a setting that is missing or wrong is named, and never shown", () => {
  expect(() => readSettings({})).toThrow(/^TEAMSPEAK_ADDRESS is missing/);
  expect(() => readSettings({ TEAMSPEAK_ADDRESS: "ts.local", TEAMSPEAK_QUERY_PORT: "many" })).toThrow(/^TEAMSPEAK_QUERY_PORT is not a port/);
  expect(() => readSettings({ TEAMSPEAK_ADDRESS: "ts.local", TEAMSPEAK_QUERY_NAME: "f1" })).toThrow(/^TEAMSPEAK_QUERY_PASSWORD is missing/);
  expect(() => readSettings({ TEAMSPEAK_ADDRESS: "ts.local", TEAMSPEAK_QUERY_PASSWORD: "secret" })).toThrow(/^TEAMSPEAK_QUERY_NAME is missing(?!.*secret)/);
});
