/** What tests need: a made-up model with the interface of OpenAI, and a proxy that leads straight to it. Only for tests. */
import { defineType, type Client } from "@f1/sdk";
import { proxyId } from "../src/connection.ts";

export { startMadeUpModel, type Asked, type MadeUpAnswer, type MadeUpModel } from "./made-up-model.ts";

/** The key that the made-up proxy gives. */
export const madeUpKey = "made-up-temporary-key";

const madeUpProxy = defineType({
  name: "made-up-proxy@1",
  outputs: { run: { portType: "state", valueType: "string@1" }, models: { portType: "state", valueType: { type: "list@1", items: "string@1" } }, moved: { portType: "state", valueType: { type: "list@1", items: "string@1" } } },
  calls: { connect: { result: "json@1" }, look: {} },
});

/**
 * In place of the plugin Model providers, for the test of a plugin that uses models. `f1` is a client with the name `model-providers`. Whoever asks for a connection gets the
 * address of the made-up model itself. `restartAt` is as when the plugin has started again, with another address.
 */
export function announceMadeUpProxy(f1: Client, address: string, clientsThatMoved: readonly string[] = []): { restartAt(address: string): void } {
  let now = address;
  let runs = 1;
  const object = f1.announce(proxyId.slice(proxyId.indexOf("/") + 1), {
    type: [madeUpProxy],
    outputs: { run: { value: "run-1" }, models: { value: [] }, moved: { value: [...clientsThatMoved] } },
    onCall: { connect: () => ({ address: now, key: madeUpKey }), look: () => {} },
  });
  return {
    restartAt(next) {
      now = next;
      object.patch({ outputs: { run: { value: `run-${++runs}` } } });
    },
  };
}
