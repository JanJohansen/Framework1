import { expect, test } from "bun:test";
import { fetchingOf } from "../src/ui/fetching.ts";

const outputs = (values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { value }]));

test("while something is fetched, one sees how many are done of how many", () => {
  expect(fetchingOf(outputs({ toFetch: 30, fetched: 90, waiting: 0 }))).toEqual({ text: "Fetching. 90 of 120 outputs are done", bar: { done: 90, all: 120 } });
});

test("it is only finished when everything has been asked about", () => {
  const fetchedAt = new Date(2026, 11, 26, 14, 5).getTime();
  expect(fetchingOf(outputs({ toFetch: 0, fetched: 3, waiting: 0, fetchedAt }))).toEqual({ text: "Everything is fetched. Last done 2026-12-26 14:05" });
  expect(fetchingOf(outputs({ toFetch: 0, fetched: 3, waiting: 0, fetchedAt, notFetched: [{ address: "a/b:outputs.c", reason: "No" }] })).text).toStartWith("Finished, except for what could not be fetched");
  expect(fetchingOf(outputs({ toFetch: 0, fetched: 3, waiting: 1, fetchedAt })).text).toStartWith("Not finished. 1 output waits");
  expect(fetchingOf(undefined).text).toContain("has just started");
});
