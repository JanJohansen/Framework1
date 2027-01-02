import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { announceMadeUpProxy, startMadeUpModel, type MadeUpModel } from "@f1/model-providers-sdk/testing";
import { defineType, type Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startOrchestrator } from "../../../plugins/orchestrator/src/plugin-server/orchestrator.ts";
import { findPi } from "../../../plugins/pi/src/plugin-server/find-pi.ts";
import { startPiHarness } from "../../../plugins/pi/src/plugin-server/pi-harness.ts";
import { startSimpleHarness } from "../../../plugins/simple-harness/src/plugin-server/simple-harness.ts";
import home1 from "../src/app.ts";

/* The links of a flow go to and from an agent in Home 1, with the roles that Home 1 has and a made-up model. */

const pluginSecret = "made-up plugin";
const ears = defineType({ name: "speech.made-up-ears@1", outputs: { heard: { portType: "event", valueType: "string@1" } } });
const mouth = defineType({ name: "speech.made-up-mouth@1", calls: { say: { arguments: { text: { valueType: { type: "string@1", maxLength: 2000 } } } } } });

let hub: TestHub;
let model: MadeUpModel;
let person: Client;
let folder: string;
let stop: () => Promise<void>;

beforeEach(async () => {
  hub = await startTestHub({ approveAll: false, plugins: ["orchestrator", "simple-harness", "pi", "model-providers", "flow", "speech"], access: home1.access, pluginSecret });
  model = startMadeUpModel();
  person = await hub.connectAdministrator();
  folder = await realpath(await mkdtemp(`${tmpdir()}/f1-house-`));
  const plugin = (name: string) => hub.connect(name, { secret: pluginSecret });
  announceMadeUpProxy(await plugin("model-providers"), model.address, ["simple-harness", "pi"]);
  const harnesses = [startSimpleHarness(await plugin("simple-harness")), startPiHarness(await plugin("pi"))];
  const closeOrchestrator = await startOrchestrator(await plugin("orchestrator"), { filesFolder: folder, url: hub.url });
  stop = async () => {
    await Promise.all(harnesses.map((each) => each.stop()));
    closeOrchestrator();
  };
});
afterEach(async () => {
  await stop();
  await hub.stop();
  await model.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});

const until = async (isSo: () => unknown) => {
  while (!(await isSo())) await Bun.sleep(2);
};

for (const harness of ["simple-harness", "pi"]) {
  // Pi must be installed, which it is not on GitHub.
  test.skipIf(harness === "pi" && !findPi())(`a flow sends what was heard to an agent in ${harness}, and what it answers is said`, async () => {
    model.answerWith(({ last }) => ({ says: `You asked: ${last}` }));
    await until(async () => (await person.get(`${harness}/type:outputs.usable.value`).catch(() => false)) === true);
    const definition = await person.call("orchestrator/definitions:calls.create", { name: "House agent", role: "", canDo: "", instructions: "", harness, models: [], mode: "Manual" });
    const agent = (await person.call("orchestrator/members:calls.create", { name: "House agent", definition, folder })) as string;
    await until(async () => (await person.get(`${agent}:outputs.status.value`)) === "free");

    const said: string[] = [];
    const speech = await hub.connect("speech", { secret: pluginSecret });
    const heard = speech.announce("ears", { type: [ears] });
    speech.announce("mouth", { type: [mouth], onCall: { say: ({ text }) => void said.push(text) } });
    const flow = await hub.connect("flow", { secret: pluginSecret });
    flow.announce("ask/link-1", { type: ["link@1"], from: "speech/ears:outputs.heard", to: `${agent}:calls.send` });
    flow.announce("ask/link-2", { type: ["link@1"], from: `${agent}:outputs.answered`, to: "speech/mouth:calls.say" });
    const errorsOf = async (link: string) => person.get(`flow/ask/${link}:outputs.error.value`).catch(() => undefined);
    await until(async () => (await errorsOf("link-1")) !== undefined && (await errorsOf("link-2")) !== undefined);
    expect([await errorsOf("link-1"), await errorsOf("link-2")]).toEqual([[], []]);

    heard.emit("heard", "Is the door closed?");
    await until(() => said.length === 1);
    expect(said[0]).toContain("Is the door closed?");
    await until(async () => (await person.get(`${agent}:outputs.status.value`)) === "free");
    heard.emit("heard", "And the window?");
    await until(() => said.length === 2);
    expect(said[1]).toContain("And the window?");
  });
}

test("a guest cannot send to an agent without a flow", async () => {
  const definition = await person.call("orchestrator/definitions:calls.create", { name: "House agent", role: "", canDo: "", instructions: "", harness: "simple-harness", models: [], mode: "Manual" });
  const agent = (await person.call("orchestrator/members:calls.create", { name: "House agent", definition, folder })) as string;
  const waits = Promise.withResolvers<void>();
  const connecting = hub.connect("tablet", { secret: "made-up", onWaiting: () => waits.resolve() });
  await waits.promise;
  await person.call("client/tablet:calls.approve");
  await expect((await connecting).call(`${agent}:calls.send`, { text: "Hello" })).rejects.toThrow("needs the access level Change");
});
