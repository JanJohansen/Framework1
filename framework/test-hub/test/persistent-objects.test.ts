import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { Database } from "bun:sqlite";
import { defineType, type LiveObject } from "@f1/sdk";
import { holdTimers, startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle, until } from "./helpers.ts";

// What an owner marks as persistent is there again after a restart of F1, until its owner takes it over.
const counter = defineType({
  name: "acme.counter@1",
  inputs: { step: { portType: "state", valueType: "number@1" } },
  outputs: { count: { portType: "state", valueType: "number@1" } },
});

let folder: string;
let file: string;
let hub: TestHub;
const times = { offlineAfter: 5, removedAfter: 20 };

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-persistent-`);
  file = `${folder}/framework1.sqlite`;
  hub = await startTestHub({ file, times });
});
afterEach(async () => {
  await hub.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
});

async function restart() {
  await hub.stop();
  hub = await startTestHub({ file, times });
}

async function announceCounter(count: number, persist = true) {
  const plugin = await hub.connect("acme");
  const object = plugin.announce("counter", { type: [counter], name: "Counter", persist, onInput: { step() {} }, outputs: { count: { value: count } } });
  await settle(plugin);
  return { plugin, object };
}

/** What is in the file now, without waiting for F1 to stop. */
function savedInFile(): LiveObject | undefined {
  const database = new Database(file, { readonly: true });
  const row = database.query<{ data: string }, []>("SELECT data FROM objects WHERE id = 'acme/counter'").get();
  database.close();
  return row ? JSON.parse(row.data) : undefined;
}

test("an object that is marked as persistent is there after a restart, offline and with its values, and stays", async () => {
  const { plugin, object } = await announceCounter(3);
  await (await hub.connect("browser")).patch("acme/counter", { inputs: { step: { value: 2 } } });
  object.patch({ outputs: { count: { value: 4 } } });
  await settle(plugin);
  await restart();
  const reader = await hub.connect("reader");
  const saved = (await reader.get("acme/counter")) as LiveObject;
  expect(saved).toMatchObject({ name: "Counter", online: false, persist: true, owner: "acme", inputs: { step: { value: 2 } }, outputs: { count: { value: 4 } } });
  await Bun.sleep(60);
  expect(await reader.get("acme/counter")).toMatchObject({ online: false });
});

test("its owner reads what was saved, and takes it over", async () => {
  await announceCounter(3);
  await restart();
  const plugin = await hub.connect("acme");
  expect(Object.keys(await plugin.get({ owner: "acme" }))).toEqual(["acme/counter"]);
  const { outputs } = (await plugin.get("acme/counter")) as LiveObject;
  plugin.announce("counter", { type: [counter], persist: true, onInput: { step() {} }, outputs: { count: { value: (outputs.count!.value as number) + 1 } } });
  await settle(plugin);
  expect(await plugin.get("acme/counter")).toMatchObject({ online: true, outputs: { count: { value: 4 } } });
});

test("one that is removed, or is not persistent any more, is gone after a restart", async () => {
  const { plugin, object } = await announceCounter(3);
  object.remove();
  await settle(plugin);
  await restart();
  await expectError((await hub.connect("reader")).get("acme/counter"), "not-found");
  await announceCounter(3);
  await hub.stop();
  hub = await startTestHub({ file, times });
  await announceCounter(3, false);
  await restart();
  await expectError((await hub.connect("reader")).get("acme/counter"), "not-found");
});

test("an owner can remove what was saved for it without announcing it again", async () => {
  await announceCounter(3);
  await restart();
  const plugin = await hub.connect("acme");
  await plugin.patch("acme/counter", null);
  await restart();
  await expectError((await hub.connect("reader")).get("acme/counter"), "not-found");
});

/** How long F1 collects changed values before it saves them. */
const savedAfter = 5000;

test("what an object is, is saved at once, and its values a little later", async () => {
  const saving = holdTimers(savedAfter);
  const { plugin, object } = await announceCounter(3);
  expect(savedInFile()?.outputs.count?.value).toBe(3);
  object.patch({ outputs: { count: { value: 4 } } });
  await settle(plugin);
  expect(savedInFile()?.outputs.count?.value).toBe(3);
  object.patch({ name: "Other" });
  await settle(plugin);
  expect(savedInFile()).toMatchObject({ name: "Other", outputs: { count: { value: 4 } } });
  saving.release();
});

test("a value is saved within seconds, also when F1 does not stop properly", async () => {
  const saving = holdTimers(savedAfter);
  const { plugin, object } = await announceCounter(3);
  object.patch({ outputs: { count: { value: 5 } } });
  await settle(plugin);
  expect(savedInFile()?.outputs.count?.value).toBe(3);
  saving.pass();
  saving.release();
  await until(() => savedInFile()?.outputs.count?.value === 5);
});

test("a type that only a saved object uses is kept", async () => {
  await announceCounter(3);
  await restart();
  const reader = await hub.connect("reader");
  await Bun.sleep(60);
  expect(await reader.get("type/acme.counter@1")).toMatchObject({ persist: true });
});
