import { startHub } from "@f1/core";
import { createCoreDb } from "@f1/core-db";
import { connect, type Client } from "@f1/sdk";

export interface TestHub {
  /** The address of the hub, for a test that sends messages of its own. */
  readonly url: string;
  connect(name: string): Promise<Client>;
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
    async stop() {
      for (const client of clients) client.close();
      await hub.stop();
    },
  };
}
