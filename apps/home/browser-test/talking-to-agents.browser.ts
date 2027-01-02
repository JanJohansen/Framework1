// @plugins audio, dashboard, flow, model-providers, orchestrator, simple-harness, speech
import { afterAll, beforeAll, expect, test } from "bun:test";
import { madeUpDevices, untilPlayed } from "@f1/audio/made-up-devices";
import { waitForEntries, type Page } from "@f1/browser-test";
import { startMadeUpModel, type MadeUpModel } from "@f1/model-providers-sdk/testing";
import type { Client } from "@f1/sdk";
import { openAs, startTestHome, type TestHome } from "./home.ts";

// Somebody asks the house something with a button on a dashboard, and hears what an agent answers. The speech models and the language model are made up.
let home: TestHome;
let administrator: Client;
let model: MadeUpModel;
let agent: string;
let board: string;

beforeAll(async () => {
  model = startMadeUpModel();
  let asked = 0;
  model.answerWith(() => ({ says: `Answer ${++asked}` }));
  home = await startTestHome({ withSpeech: true, withAgents: model.address });
  administrator = await home.connectAdministrator();
  for (const id of ["audio/manager", "speech/studio", "orchestrator/members", "simple-harness/type"]) while ((await administrator.get(`${id}:online` as string).catch(() => false)) !== true) await Bun.sleep(5);
  const call = (address: string, given: object) => administrator.call(address, given as never) as Promise<string>;
  const definition = await call("orchestrator/definitions:calls.create", { name: "Helper", role: "", canDo: "", instructions: "Answer in one sentence.", harness: "simple-harness", models: [], mode: "Plan" });
  agent = await call("orchestrator/members:calls.create", { name: "House agent", definition });
  const [router, hears, says] = [await call("audio/manager:calls.makeGlobalPushToTalk", { name: "Ask the house" }), await call("speech/studio:calls.makeSpeechToText", { name: "House hears" }), await call("speech/studio:calls.makeTextToSpeech", { name: "Anna" })];
  const flow = await call("flow/engine:calls.create", { name: "House" });
  const nodes = Object.entries({ ask: router, hears, agent, says }).map(([id, object], place) => ({ id, object, x: place * 400, y: 0 }));
  const links = [["ask", "outputs.microphone", "hears", "inputs.audio"], ["hears", "outputs.heard", "agent", "calls.send"], ["agent", "outputs.answered", "says", "calls.say"], ["says", "outputs.audio", "ask", "inputs.reply"]] as const;
  await call(`${flow}:calls.saveDraft`, { flowGraph: { nodes, links: links.map(([from, output, to, input], place) => ({ id: `l${place}`, from: { node: from, port: output }, to: { node: to, port: input } })) } });
  await call(`${flow}:calls.deploy`, {});
  board = await call("dashboard/dashboards:calls.create", { name: "Kitchen", layout: { screen: "computer", cards: [{ key: "ask", type: "object", object: router, x: 0, y: 0, width: 4, height: 3 }] } });
});
afterAll(async () => {
  await home?.stop();
  await model.stop();
});

/** Opens the dashboard with a made-up microphone and loudspeaker. */
async function openBoard(page: Page) {
  await page.prepare(madeUpDevices);
  await page.goTo(`${home.address}/#/${board}`);
  await page.reload();
  await page.waitFor("button.hold", "Push to talk");
}
async function ask(page: Page) {
  await page.evaluate("window.heard = []; window.recordedSeconds = 0");
  await page.holdMouse("button.hold");
  await page.waitFor("button.hold", "Talking");
  await page.waitUntil("half a second to be said", "window.recordedSeconds > 0.5");
  await page.letGoOfMouse();
}

test("an agent answers the browser that asks, from two browsers, also that of a guest", async () => {
  const first = await home.openAsAdministrator();
  await waitForEntries(first, 9);
  const second = await openAs(home, administrator, "role/guest");
  await openBoard(first);
  await openBoard(second);
  await ask(first);
  await untilPlayed(first, "Answer 1");
  await first.waitFor("button.hold", "Push to talk");
  await ask(second);
  await untilPlayed(second, "Answer 2");
  // The second answer was not played where the first one was.
  expect(await first.evaluate("window.heard.length")).toBe(0);
});

test("an agent is found in the flow editor like other objects", async () => {
  const page = await home.openAsAdministrator();
  await administrator.call("flow/engine:calls.create", { name: "Another" });
  await page.goTo(`${home.address}/#/flow/another`);
  await page.click("[role=tab]", "Objects");
  await page.type(".left-panel [type=search]", "House agent");
  await page.click(".left-panel .entry", "House agent");

  for (const port of ["Send", "Answered", "Status"]) await page.waitFor("main", port);
});
