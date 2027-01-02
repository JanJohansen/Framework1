import { announceMadeUpProxy } from "@f1/model-providers-sdk/testing";
import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import type { ServedHarness } from "@f1/orchestrator-sdk/harness";
import { startMadeUpModel, tryHarness, until, type MadeUpModel, type TriedHarness } from "@f1/orchestrator-sdk/testing";
import { afterEach, describe, expect, test } from "bun:test";
import { startSimpleHarness } from "../src/plugin-server/simple-harness.ts";

describe("the harness type", () => {
  let hub: TestHub;
  let model: MadeUpModel;
  let browser: Client;
  let served: ServedHarness | undefined;
  afterEach(async () => {
    await served?.stop();
    await hub.stop();
    await model.stop();
  });
  async function start() {
    hub = await startTestHub({ plugins: ["simple-harness", "model-providers"] });
    model = startMadeUpModel(undefined, { models: ["made-up/loaded", "made-up/other"] });
    browser = await hub.connect("browser-1");
  }
  const type = async () => ((await browser.get("simple-harness/type")) as LiveObject).outputs;

  test("has the models of the model providers, and says so when that plugin does not run", async () => {
    await start();
    served = startSimpleHarness(await hub.connect("simple-harness"));
    await until(async () => String((await type()).problem?.value).includes("Model providers is not running"));
    expect((await type()).usable!.value).toBe(false);
    announceMadeUpProxy(await hub.connect("model-providers"), model.address, ["simple-harness"]);
    await until(async () => (await type()).usable?.value === true);
    expect((await type()).models!.value).toEqual(["made-up/loaded", "made-up/other"]);
    expect((await type()).problem?.value).toBeUndefined();
  });
});

describe("an agent", () => {
  let tried: TriedHarness;
  afterEach(() => tried.stop());
  const start = async () => void (tried = await tryHarness({ name: "simple-harness", serve: startSimpleHarness }));

  test("uses the next model when the first does not answer, and is told why", async () => {
    await start();
    tried.model.answerWith((asked) => (asked.model === "made-up/other" ? { says: "The other one" } : { refusal: 404, says: "The model is not loaded" }));
    await tried.call("setModels", { models: ["made-up/model", "made-up/other"] });
    await tried.start("Hello");
    await until(() => tried.told.some(({ text }) => text === "The other one"));
    expect(tried.told.find(({ from }) => from === "harness")?.text).toBe("made-up/model could not be used: The model is not loaded. made-up/other is used instead.");
    expect(await tried.output("model")).toBe("made-up/other");
    await tried.untilOutput("status", "free");
  });

  test("whose session starts before the list of models has arrived waits for it", async () => {
    await start();
    await tried.call("setModels", { models: [] });
    const list = Promise.withResolvers<void>();
    tried.model.holdListUntil(list.promise);
    await tried.orchestrator.call("simple-harness/harness/developer-1:calls.restart");
    await tried.start("Hello");
    list.resolve();
    await until(() => tried.told.some(({ from }) => from !== "person" && from !== undefined));
    expect(tried.told.findLast(({ from }) => from === "agent")?.text).toBe("Fine.");
    expect(await tried.output("model")).toBe("made-up/model");
  });

  test("is told about an answer that breaks off, and can go on", async () => {
    await start();
    tried.model.answerWith(() => ({ says: "I was about to", breaksOff: true }));
    await tried.start("Hello");
    await until(() => tried.told.some(({ text }) => text?.includes("stopped in the middle") ?? false));
    await tried.untilOutput("status", "free");
    tried.model.answerWith(() => ({ says: "Now it works" }));
    await tried.call("send", { text: "Go on" });
    await until(() => tried.told.some(({ text }) => text === "Now it works"));
  });
});
