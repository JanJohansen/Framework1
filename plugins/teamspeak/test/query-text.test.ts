import { expect, test } from "bun:test";
import { escaped, readItems, readProblem } from "../src/plugin-server/query-text.ts";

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
