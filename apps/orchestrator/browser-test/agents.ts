import { mkdir } from "node:fs/promises";
import { saveConfiguration, startTestApp, type TestApp } from "@f1/browser-test";
import type { Client } from "@f1/sdk";
import { pluginsOf } from "@f1/server";
import { withMadeUpModels } from "@f1/speech/with-made-up-models";
import { startMadeUpModel, type MadeUpModel } from "@f1/orchestrator-sdk/testing";
import orchestrator from "../src/app.ts";

/** Agents 1 as it is in daily use, with a made-up model. No test reaches a real one. */
export interface TestAgents extends TestApp {
  readonly model: MadeUpModel;
  /** An empty folder for agents to work in. */
  readonly folder: string;
}

/** `withSpeech` gives it the plugins Audio and Speech, with made-up models. */
export async function startTestAgents({ withSpeech = false } = {}): Promise<TestAgents> {
  const withoutSpeech = { ...orchestrator, approvedPlugins: orchestrator.approvedPlugins?.filter((name) => !["audio", "speech"].includes(name)) };
  const model = startMadeUpModel();
  /** As in an app from before there were model providers. Each harness moves its address, and the default one would lead to what really runs on this computer. */
  const prepare = async (dataFolder: string) => {
    for (const harness of ["simple-harness", "pi"]) await saveConfiguration(dataFolder, `${harness}/models`, { address: model.address });
  };
  const started = await startTestApp({ ...(withSpeech ? { app: orchestrator, plugins: pluginsOf(orchestrator).map(withMadeUpModels) } : { app: withoutSpeech }), prepare }).catch(async (error) => {
    await model.stop();
    throw error;
  });
  const folder = `${started.dataFolder}/word-counter`;
  await mkdir(folder, { recursive: true });
  return {
    ...started,
    model,
    folder,
    async connectAdministrator(name) {
      const client = await started.connectAdministrator(name);
      await untilReady(client);
      return client;
    },
    async stop() {
      try {
        await started.stop();
      } finally {
        await model.stop();
      }
    },
  };
}

/** Until the client can call the plugins, also after a restart of F1. They have programs of their own, which can start later than F1. */
export async function untilReady(client: Client): Promise<void> {
  for (const id of ["orchestrator/members", "orchestrator/log", "simple-harness/type"]) while ((await client.get(`${id}:online`).catch(() => false)) !== true) await Bun.sleep(5);
}

/** Makes an agent from a definition of its own, and returns what the address has for it. */
export async function makeAgent(client: Client, { name = "Developer 1", mode = "Accept edits", folder }: { name?: string; mode?: string; folder: string }): Promise<string> {
  const definition = await client.call("orchestrator/definitions:calls.create", { name: name.replace(/ \d+$/, ""), role: "a careful software developer", canDo: "Writes and changes TypeScript", instructions: "Test what you change.", harness: "simple-harness", models: [], mode });
  return ((await client.call("orchestrator/members:calls.create", { name, definition, folder })) as string).split("/")[1]!;
}
