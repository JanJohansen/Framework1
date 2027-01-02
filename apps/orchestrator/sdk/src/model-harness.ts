import { defineType, pluginConfiguration, type Client } from "@f1/sdk";
import { followModelAccess, listModels, proxyId, type ModelAccess } from "@f1/model-providers-sdk/connection";
import { serveHarness, type HarnessOptions, type ServedHarness } from "./harness.ts";

export interface ModelHarnessOptions extends Omit<HarnessOptions, "look" | "beforeLook" | "settings"> {
  /** Why it cannot be used although there are models, such as that a program is not installed. */
  problem?(): string | undefined;
}

/**
 * Makes a plugin into a harness whose agents use the models of the plugin Model providers. The program of each agent gets a `ModelAccess` as its settings, and another one each
 * time that the connection has changed.
 */
export function serveModelHarness(f1: Client, { problem, ...options }: ModelHarnessOptions): ServedHarness {
  let access: ModelAccess = {};
  const { lookAgain } = followModelAccess(f1, {
    beforeFirst: ({ moved }) => ((moved?.value as readonly string[] | undefined)?.includes(f1.name) ? Promise.resolve() : moveOldSettings(f1)),
    onChange(given) {
      access = given;
      served.settingsChanged().catch((error: Error) => console.error(`${f1.name}: ${error.message}`));
    },
  });
  const served = serveHarness(f1, {
    ...options,
    beforeLook: lookAgain,
    async look() {
      const why = problem?.();
      return why ? { models: [], problem: why } : { models: (await listModels(access)).map(({ id }) => id) };
    },
    settings: () => ({ ...access }),
  });
  return served;
}

/**
 * Until 2027-01-02, each harness plugin had an address and a key of its own. The address becomes a model provider, also when it is the default, so that agents go on as before.
 * The key is removed, since only the model provider is to have one, and the page says that it must be set again.
 */
async function moveOldSettings(f1: Client): Promise<void> {
  const told = Promise.withResolvers<{ address: string; hadKey: boolean }>();
  const old = f1.announce("models", {
    type: [
      defineType({
        name: `${f1.name}.models@1`,
        isSystem: true,
        description: "Where the models were before there were model providers",
        config: { address: { valueType: "string@1", default: "http://127.0.0.1:8888/v1" }, key: { valueType: "string@1", secret: true } },
      }),
      pluginConfiguration,
    ],
    onConfig: ({ address, key }) => told.resolve({ address, hadKey: Boolean(key?.trim()) }),
  });
  try {
    await f1.call(`${proxyId}:calls.adopt`, await told.promise);
    await f1.patch(old.id, { config: { address: null, key: null } });
  } finally {
    old.remove();
  }
}
