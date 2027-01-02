import { startModelProviders, type ModelProviders } from "@f1/model-providers/start";
import { proxyId } from "@f1/model-providers-sdk/connection";
import type { TestHub, TestHubOptions } from "@f1/test-hub";

/** All clients of a test hub are guests, also the harnesses, so they are allowed what a plugin may do in the app. */
export const practiceAccess: NonNullable<TestHubOptions["access"]> = { rules: { guest: { typeRules: [{ type: "model-providers.proxy", level: "change" }] } } };

/** Starts the plugin Model providers with the real models at `MODEL_ADDRESS`, whose key is in `MODEL_KEY`. */
export async function startPracticeModels(hub: TestHub): Promise<ModelProviders> {
  const started = await startModelProviders(await hub.connect("model-providers"), { lookEvery: 60_000, retryTimes: [1000] });
  const person = await hub.connectAdministrator();
  const provider = (await person.call(`${proxyId}:calls.create`, { name: "Practice", address: process.env.MODEL_ADDRESS ?? "http://127.0.0.1:8888/v1" })) as string;
  await person.patch(provider, { config: { isUsedUnchosen: true, ...(process.env.MODEL_KEY && { key: process.env.MODEL_KEY }) } });
  await person.call(`${provider}:calls.look`);
  return started;
}
