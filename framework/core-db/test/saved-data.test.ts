import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openSavedData } from "../src/saved-data.ts";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "f1-saved-data-"));
});
afterEach(() => rm(folder, { recursive: true, force: true }));

test("a file from when recording was the name of a policy is changed to yes and no, and everything else is kept", () => {
  const file = join(folder, "saved.db");
  openSavedData(file).close();
  const type = { id: "type/lamp@1", type: ["type@1"], owner: "f1", outputs: {}, recording: { all: "off" }, definition: { inputs: { on: {} }, outputs: { on: { portType: "state", recording: "on-off", name: "On" }, note: { portType: "state" } } } };
  const other = { id: "f1/other", type: [], owner: "f1", outputs: { note: { value: "measurement" } } };
  const before = new Database(file);
  for (const object of [type, other]) before.run("INSERT INTO objects (id, data) VALUES (?, ?)", [object.id, JSON.stringify(object)]);
  before.run("INSERT INTO recordings (id, data) VALUES (?, ?)", ["hue/a", JSON.stringify({ all: "log", "outputs.on": "off" })]);
  before.close();
  // Opening it again changes nothing more.
  for (const _ of [1, 2]) {
    const saved = openSavedData(file);
    expect(saved.recordings.all()).toEqual(new Map([["hue/a", { all: true, "outputs.on": false }]]));
    expect(saved.objects() as unknown[]).toEqual([{ ...type, recording: { all: false }, definition: { inputs: { on: {} }, outputs: { on: { portType: "state", recording: true, name: "On" }, note: { portType: "state" } } } }, other]);
    saved.close();
  }
});
