import { expect, test } from "bun:test";
import { partText, readBackups, reasonText } from "../src/ui/backups.ts";

const backup = { name: "framework1-history-2026-12-26-030000-nightly.sqlite", part: "history", reason: "nightly", ts: 1, bytes: 2 } as const;

test("the object says which backups there are, and what is wrong", () => {
  const outputs = { backups: { value: [backup] }, folder: { value: "D:/copies" }, isRestoring: { value: false }, error: { value: ["The disk is full"] } };
  expect(readBackups({ outputs })).toEqual({ backups: [backup], folder: "D:/copies", isRestoring: false, problems: ["The disk is full"] });
  expect(readBackups({ outputs: { ...outputs, restored: { value: backup } } }).restored).toEqual(backup);
});

test("what a backup is and why it is there are in words", () => {
  expect([partText(backup), reasonText(backup), reasonText({ reason: "something-new" })]).toEqual(["History", "Made at night", "something-new"]);
});
