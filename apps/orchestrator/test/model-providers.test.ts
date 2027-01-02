import { startModelProviders, type ModelProviders } from "@f1/model-providers/start";
import { pluginConfiguration, type Client, type LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import type { ServedHarness } from "@f1/orchestrator-sdk/harness";
import { startMadeUpModel, until, type MadeUpModel } from "@f1/orchestrator-sdk/testing";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { startPiHarness } from "../../../plugins/pi/src/plugin-server/pi-harness.ts";
import { startSimpleHarness } from "../../../plugins/simple-harness/src/plugin-server/simple-harness.ts";
import app from "../src/app.ts";

/* An Agents 1 from before there were model providers gets this version: each harness has an address and a key of its own. */

const secret = "very-secret";
const pluginSecret = "made-up plugin";
let hub: TestHub;
let model: MadeUpModel;
let person: Client;
let providers: ModelProviders;
let harnesses: ServedHarness[];

beforeEach(async () => {
  hub = await startTestHub({ plugins: ["simple-harness", "pi", "model-providers"], access: app.access, pluginSecret });
  model = startMadeUpModel();
  person = await hub.connectAdministrator();
  harnesses = [];
});
afterEach(async () => {
  await Promise.all(harnesses.map((each) => each.stop()));
  await providers.stop();
  await hub.stop();
  await model.stop();
});
const connectPlugin = (name: string) => hub.connect(name, { secret: pluginSecret });
const start = async () => {
  harnesses = [startSimpleHarness(await connectPlugin("simple-harness")), startPiHarness(await connectPlugin("pi"))];
  providers = await startModelProviders(await connectPlugin("model-providers"), { lookEvery: 1e8, retryTimes: [1e8] });
};
const allProviders = async () => Promise.all(Object.keys(await person.get({ type: "model-provider@1" })).map(async (id) => (await person.get(id)) as LiveObject));
const isGone = (id: string) => person.get(id).then(() => false, () => true);

test("the address of both harnesses becomes one model provider, the keys are gone, and agents can work", async () => {
  await hub.configure("simple-harness/models", { address: model.address, key: secret });
  await hub.configure("pi/models", { address: model.address });
  await start();
  await until(async () => (await person.get("simple-harness/type:outputs.usable.value").catch(() => false)) === true);
  await until(async () => (await isGone("simple-harness/models")) && (await isGone("pi/models")));
  const [provider, ...others] = await allProviders();
  expect(others).toEqual([]);
  expect(provider!.config).toMatchObject({ address: model.address, isUsedUnchosen: true });
  expect(provider!.config!.key).toBeUndefined();
  expect(JSON.stringify(provider!.outputs.error?.value)).toContain("The key was not moved");
  expect(model.keys).not.toContain(`Bearer ${secret}`);
  // F1 would give it to an object that comes back with the same ID.
  const plugin = await connectPlugin("simple-harness");
  const told = Promise.withResolvers<unknown>();
  plugin.announce("models", { type: [pluginConfiguration], definition: { config: { key: { valueType: "string@1", secret: true } } }, onConfig: (config: unknown) => told.resolve(config) } as never);
  expect(JSON.stringify(await told.promise)).not.toContain(secret);
});

test("different addresses become two model providers", async () => {
  const other = startMadeUpModel();
  try {
    await hub.configure("simple-harness/models", { address: model.address });
    await hub.configure("pi/models", { address: other.address });
    await start();
    await until(async () => (await allProviders()).length === 2 && (await isGone("simple-harness/models")) && (await isGone("pi/models")));
    expect((await allProviders()).map(({ config }) => config!.address).sort()).toEqual([model.address, other.address].sort());
  } finally {
    await other.stop();
  }
});
