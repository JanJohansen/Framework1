import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startMadeUpModel, tryHarness, until, type MadeUpModel, type TriedHarness } from "@orchestrator/sdk/testing";
import type { ServedHarness } from "@orchestrator/sdk/harness";
import { oneAddress } from "@orchestrator/sdk/models";
import { startSimpleHarness } from "../src/plugin-server/simple-harness.ts";

let hub: TestHub;
let model: MadeUpModel;
let browser: Client;
let served: ServedHarness | undefined;
let tried: TriedHarness | undefined;

beforeEach(async () => {
  hub = await startTestHub({ plugins: ["simple-harness"] });
  model = startMadeUpModel(undefined, { models: ["made-up/loaded", "made-up/other"] });
  browser = await hub.connect("browser-1");
});
afterEach(async () => {
  await tried?.stop();
  await served?.stop();
  tried = served = undefined;
  await hub.stop();
  await model.stop();
});

const type = async () => ((await browser.get("simple-harness/type")) as { outputs: Record<string, { value?: unknown }> }).outputs;
const serve = async (f1: Client, address: string, on: TestHub, more = {}) => {
  await on.configure("simple-harness/models", { address, ...more });
  return startSimpleHarness(f1);
};

test("the models of the program can be chosen, and its key is sent and shown to nobody", async () => {
  served = await serve(await hub.connect("simple-harness"), `${model.address}/`, hub, { key: "very-secret" });
  await until(async () => (await type()).usable?.value === true);
  expect((await type()).models!.value).toEqual(["made-up/loaded", "made-up/other"]);
  expect(model.keys).toContain("Bearer very-secret");
  expect(JSON.stringify(await browser.get("simple-harness/models"))).not.toContain("very-secret");
});

test("when the program does not answer, the harness says so, and looks again when it is asked to", async () => {
  await model.stop();
  served = await serve(await hub.connect("simple-harness"), model.address, hub);
  await until(async () => String((await type()).problem?.value).includes("does not answer"));
  expect((await type()).usable!.value).toBe(false);
  model = startMadeUpModel(undefined, { port: Number(new URL(model.address).port) });
  await browser.call("simple-harness/type:calls.look");
  expect((await type()).usable!.value).toBe(true);
  expect((await type()).problem?.value).toBeUndefined();
});

test("the next model is used when the first does not answer, and it is told why", async () => {
  tried = await tryHarness({ name: "simple-harness", serve: (f1, { address }, on) => serve(f1, address, on) });
  tried.model.answerWith((asked) => (asked.model === "made-up/other" ? { says: "The other one" } : { refusal: 404, says: "The model is downloaded but not loaded. Send an API key" }));
  await tried.call("setModels", { models: ["made-up/model", "made-up/other"] });
  await tried.start("Hello");
  await until(() => tried!.told.some(({ text }) => text === "The other one"));
  expect(tried.told.find(({ from }) => from === "harness")?.text).toMatch(/^made-up\/model could not be used: .*with a key.*made-up\/other is used instead/);
  expect(await tried.output("model")).toBe("made-up/other");
  await tried.untilOutput("status", "free");
});

test("a session that starts before the list of models has arrived waits for it", async () => {
  tried = await tryHarness({ name: "simple-harness", serve: (f1, { address }, on) => serve(f1, address, on) });
  await tried.call("setModels", { models: [] });
  const list = Promise.withResolvers<void>();
  tried.model.holdListUntil(list.promise);
  await tried.orchestrator.call("simple-harness/harness/developer-1:calls.restart");
  await tried.start("Hello");
  list.resolve();
  await until(() => tried!.told.some(({ from }) => from !== "person" && from !== undefined));
  expect(tried.told.findLast(({ from }) => from === "agent")?.text).toBe("Fine.");
  expect(await tried.output("model")).toBe("made-up/model");
});

test("an answer that breaks off is told about, and the agent can go on", async () => {
  tried = await tryHarness({ name: "simple-harness", serve: (f1, { address }, on) => serve(f1, address, on) });
  tried.model.answerWith(() => ({ says: "I was about to", breaksOff: true }));
  await tried.start("Hello");
  await until(() => tried!.told.some(({ text }) => text?.includes("stopped in the middle") ?? false));
  await tried.untilOutput("status", "free");
  tried.model.answerWith(() => ({ says: "Now it works" }));
  await tried.call("send", { text: "Go on" });
  await until(() => tried!.told.some(({ text }) => text === "Now it works"));
});

test("a program that has loaded no model and wants a key to do it is told about in plain words", async () => {
  tried = await tryHarness({ name: "simple-harness", serve: (f1, { address }, on) => serve(f1, address, on) });
  // What Unsloth Studio answers.
  tried.model.answerWith(() => ({ refusal: 400, says: "No model is loaded, and keyless API access cannot load 'made-up/model' by request. Load it in Unsloth Studio, or send an Unsloth API key." }));
  await tried.start("Hello");
  await until(async () => String(await tried!.output("problem")).includes("The model is not loaded"));
  expect(await tried.output("problem")).toContain("Set it in Admin, under Configuration, or load the model yourself");
  await tried.untilOutput("status", "free");
});

test("a refused key is told without the key", async () => {
  tried = await tryHarness({ name: "simple-harness", serve: (f1, { address }, on) => serve(f1, address, on, { key: "very-secret" }) });
  tried.model.answerWith(() => ({ refusal: 401, says: "Bad key" }));
  await tried.start("Hello");
  await until(() => tried!.told.some(({ from }) => from === "harness"));
  expect(JSON.stringify(tried.told)).toContain("refused the key");
  expect(JSON.stringify(tried.told)).not.toContain("very-secret");
  await tried.untilOutput("status", "free");
});

test("localhost becomes one address, since Bun would otherwise try two, and cut the one that it does not need", () => {
  expect(oneAddress("http://localhost:8888/v1")).toBe("http://127.0.0.1:8888/v1");
  expect(oneAddress("https://LOCALHOST/v1/")).toBe("https://127.0.0.1/v1");
  for (const other of ["http://127.0.0.1:1234/v1", "http://[::1]:1234/v1", "http://localhost.example.com/v1", "http://models.example.com/localhost/v1", "", "not an address"]) expect(oneAddress(other)).toBe(other);
});
