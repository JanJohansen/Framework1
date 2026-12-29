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

test("what a plugin has saved is there when the plugin has got another name, and nothing else is changed", () => {
  const file = join(folder, "saved.db");
  const before = openSavedData(file);
  const agent = { id: "robots/robot-1", type: ["robots.robot@1"], owner: "robots", online: false, tags: { client: ["client/robot-1"] }, outputs: { about: { value: "robots are here" } } };
  const type = { id: "type/robots.robot@1", type: ["type@1"], owner: "f1", online: true, outputs: {}, definition: { outputs: { place: { portType: "state", valueType: "robots.place@1" } } } };
  const plugin = { id: "plugin/robots", type: ["plugin@1"], owner: "f1", online: true, outputs: { disabled: { value: true } } };
  const flow = { id: "flow/flow-1", type: ["flow.flow@1"], owner: "flow", online: false, outputs: { nodes: { value: { n1: { object: "robots/robot-1" }, n2: { object: "robots-2/robot-1" } } } } };
  before.saveObjects([agent, type, plugin, flow] as never);
  before.configs.save("robots/robot-1", { values: { level: "run" }, secrets: ["part"] });
  before.userTags.save("robots/robot-1", { place: ["attic"] });
  before.recordings.save("type/robots.robot@1", { all: true });
  before.savePrivate("plugins", { used: ["flow", "robots"], removed: [], instances: [{ name: "robots-2", title: "Robots", plugin: "robots" }] });
  before.close();
  // Opening it again changes nothing more.
  for (const _ of [1, 2]) {
    const saved = openSavedData(file, { robots: "machines" });
    expect(saved.objects() as unknown[]).toEqual([
      { ...agent, id: "machines/robot-1", type: ["machines.robot@1"], owner: "machines" },
      { ...type, id: "type/machines.robot@1", definition: { outputs: { place: { portType: "state", valueType: "machines.place@1" } } } },
      { ...plugin, id: "plugin/machines" },
      { ...flow, outputs: { nodes: { value: { n1: { object: "machines/robot-1" }, n2: { object: "robots-2/robot-1" } } } } },
    ]);
    expect(saved.configs.all()).toEqual(new Map([["machines/robot-1", { values: { level: "run" }, secrets: ["part"] }]]));
    expect(saved.userTags.all()).toEqual(new Map([["machines/robot-1", { place: ["attic"] }]]));
    expect(saved.recordings.all()).toEqual(new Map([["type/machines.robot@1", { all: true }]]));
    expect(saved.getPrivate("plugins")).toEqual({ used: ["flow", "machines"], removed: [], instances: [{ name: "robots-2", title: "Robots", plugin: "machines" }] });
    saved.close();
  }
});
