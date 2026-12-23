import { startHub, type SubscriptionCount } from "@f1/core";
import { createCoreDb } from "@f1/core-db";
import { connect, type Client } from "@f1/sdk";

export type { SubscriptionCount };

/**
 * A hub that runs inside a test. Get one from `startTestHub`, connect as many clients as the test needs,
 * and call `stop` at the end, which also closes the clients.
 */
export interface TestHub {
  /** The address of the hub, for a test that sends messages of its own. */
  readonly url: string;
  connect(name: string): Promise<Client>;
  /** How many clients subscribe to the address, and whether the owner has been asked for it. */
  subscriptions(address: string): SubscriptionCount;
  stop(): Promise<void>;
}

/** Starts the real hub and Core DB with everything in memory, and with every client approved. */
export async function startTestHub(): Promise<TestHub> {
  const hub = startHub({ coreDb: createCoreDb(), hostname: "127.0.0.1", port: 0 });
  const clients: Client[] = [];

  return {
    url: hub.url,
    async connect(name) {
      const client = await connect({ url: hub.url, name });
      clients.push(client);
      return client;
    },
    subscriptions: hub.subscriptions,
    async stop() {
      for (const client of clients) client.close();
      await hub.stop();
    },
  };
}
