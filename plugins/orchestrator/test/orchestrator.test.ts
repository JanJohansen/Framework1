import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { defineType, type Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { agent, type Entry } from "@f1/orchestrator-sdk";
import { until } from "@f1/orchestrator-sdk/testing";
import { openLog } from "../src/plugin-server/log.ts";
import { startOrchestrator } from "../src/plugin-server/orchestrator.ts";
import type { LoggedEntry } from "../src/types/own-types.ts";

let hub: TestHub;
let filesFolder: string;
let harness: Client;
let page: Client;
let stop: (() => void) | undefined;
let orchestrator: Client;

beforeEach(async () => {
  filesFolder = await mkdtemp(`${tmpdir()}/f1-orchestrator-`);
  hub = await startTestHub({ plugins: ["orchestrator", "made-up"] });
  harness = await hub.connect("made-up");
  page = await hub.connect("browser-1");
});
afterEach(async () => {
  await end();
  await hub.stop();
  await rm(filesFolder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});

async function start() {
  orchestrator = await hub.connect("orchestrator");
  stop = await startOrchestrator(orchestrator, { filesFolder, url: hub.url });
}
async function end() {
  stop?.();
  stop = undefined;
  orchestrator?.close();
}

/** An agent of a made-up harness, which does what the test says. */
function madeUpAgent(session: string) {
  const told: (Entry & { number: number; session: string })[] = [];
  let number = 0;
  const object = harness.announce("agent/developer-1", {
    type: [agent],
    name: "Developer 1",
    outputs: { status: { value: "working" }, mode: { value: "Manual" }, session: { value: session } },
    onCall: { entriesAfter: ({ number: after }) => ({ entries: told.filter((entry) => entry.number > after) }) },
  });
  return {
    id: object.id,
    remove: () => object.remove(),
    /** `isHeard` is whether the event arrives. */
    does(id: string, { ends = true, isHeard = true } = {}) {
      const earlier = told.findIndex((entry) => entry.id === id);
      const entry = { id, type: "tool" as const, title: `Tool ${id}`, start: earlier < 0 ? Date.now() : told[earlier]!.start, ...(ends && { end: Date.now() }), number: ++number, session };
      if (earlier >= 0) told.splice(earlier, 1);
      told.push(entry);
      if (isHeard) object.emit("entry", entry);
    },
  };
}

const saved = () => {
  const log = openLog(`${filesFolder}/log.sqlite`);
  try {
    return log.read({}).entries;
  } finally {
    log.close();
  }
};

test("what an agent does is saved, and told when it has been", async () => {
  await start();
  const heard: LoggedEntry[] = [];
  const entries = page.subscribe("orchestrator/log:outputs.entry");
  entries.onEvent(({ data }) => heard.push(data as LoggedEntry));
  await entries.ready;
  const developer = madeUpAgent("one");
  developer.does("a", { ends: false });
  developer.does("a");
  await until(() => heard.some(({ id, end }) => id === "a" && end !== undefined));
  expect(saved()).toMatchObject([{ id: "a", agent: developer.id, session: "one", position: 1 }]);
});

test("nothing is missing after the orchestrator has been away while an agent worked", async () => {
  await start();
  const developer = madeUpAgent("one");
  developer.does("a");
  developer.does("b", { ends: false });
  await until(() => saved().length === 2);
  await end();
  developer.does("b", { isHeard: false });
  developer.does("c", { isHeard: false });
  await start();
  await until(() => saved().length === 3);
  expect(saved().map(({ id, end }) => [id, end !== undefined])).toEqual([["a", true], ["b", true], ["c", true]]);
});

test("an event that did not arrive is discovered with the next one", async () => {
  await start();
  const developer = madeUpAgent("one");
  developer.does("a");
  await until(() => saved().length === 1);
  developer.does("b", { isHeard: false });
  developer.does("c");
  await until(() => saved().length === 3);
});

test("what an agent did when it disappeared does not go on for ever", async () => {
  await start();
  const developer = madeUpAgent("one");
  developer.does("a", { ends: false });
  await until(() => saved().length === 1);
  developer.remove();
  await until(() => saved()[0]!.end !== undefined);
});

test("what went on when F1 was stopped has ended when it starts again", async () => {
  const log = openLog(`${filesFolder}/log.sqlite`);
  log.save({ id: "a", type: "tool", title: "Tool", start: Date.now(), number: 1 }, { agent: "made-up/agent/gone", session: "old" });
  log.close();
  await start();
  expect(saved()[0]!.end).toBeDefined();
});

test("only an administrator can read the log", async () => {
  await start();
  await expect(page.call("orchestrator/log:calls.read")).rejects.toThrow("needs the access level Change");
});

test("entries older than the setting are removed", async () => {
  const day = 24 * 60 * 60 * 1000;
  const log = openLog(`${filesFolder}/log.sqlite`);
  for (const [id, days] of [["old", 40], ["older", 20], ["new", 1]] as const) {
    const moment = Date.now() - days * day;
    log.save({ id, type: "tool", title: id, start: moment, end: moment, number: 1 }, { agent: "made-up/agent/gone", session: id });
  }
  log.close();
  await start();
  await until(() => saved().length === 2);
  await hub.configure("orchestrator/settings", { keepLogDays: 10 });
  await until(() => saved().length === 1);
  expect(saved()[0]!.id).toBe("new");
});

test("the settings are whole numbers, also for an F1 that has saved them without a step", async () => {
  const before = await hub.connect("orchestrator");
  const config = { agentsAtOnce: { valueType: { type: "number@1", min: 1, max: 20 }, default: 4, name: "Agents at once" } } as const;
  before.announce("settings", { type: [defineType({ name: "orchestrator.settings@1", config })], name: "Teams" });
  await until(async () => (await page.get("type/orchestrator.settings@1:definition.config").catch(() => undefined)) !== undefined);
  before.close();
  await start();
  const steps = async () => Object.values((await page.get("type/orchestrator.settings@1:definition.config")) as Record<string, { valueType: { step?: number } }>).map(({ valueType }) => valueType.step);
  await until(async () => Bun.deepEquals(await steps(), [1, 1, 1, 1, 1]));
});
