import { announcePluginObjects, createAdministratorCode, startHub, startNotifications, type AppAccess, type HubTimes, type SubscriptionCount } from "@f1/core";
import { createCoreDb } from "@f1/core-db";
import { administratorRole, connect, type Client, type ConnectOptions } from "@f1/sdk";

export { holdTimers, type HeldTimers } from "./held-timers.ts";
export { refusedAfterRelease, sharedTypesIn } from "./released-types.ts";
export type { SubscriptionCount };

/**
 * A hub that runs inside a test. Get one from `startTestHub`, connect as many clients as the test needs,
 * and call `stop` at the end, which also closes the clients.
 */
export interface TestHub {
  /** The address of the hub, for a test that sends messages of its own. */
  readonly url: string;
  /** The options are those of `connect` in the SDK, such as the secret. */
  connect(name: string, options?: Partial<ConnectOptions>): Promise<Client>;
  /** A client that is an administrator, which others are not while all are approved. It is the same one each time. */
  connectAdministrator(): Promise<Client>;
  /** Makes the code that approves a waiting client, as the command on the computer of the server does. */
  createAdministratorCode(): Promise<string>;
  /**
   * Sets the configuration of an object as an administrator does, such as the settings of a plugin. It can also be done before the owner has announced the
   * object, as when F1 has it from the last time that the owner ran.
   */
  configure(id: string, config: Record<string, unknown>): Promise<void>;
  /** How many clients subscribe to the address, and whether the owner has been asked for it. */
  subscriptions(address: string): SubscriptionCount;
  /** The IDs of the index objects that exist, one for each query that somebody subscribes to. */
  queries(): Promise<string[]>;
  stop(): Promise<void>;
}

export interface TestHubOptions {
  /** `false` makes every client wait for approval, as in daily use. */
  approveAll?: boolean;
  /** What is done with the code that F1 makes when a browser waits and no other can let it in. Without it, no code is made. */
  showAdministratorCode?(code: string): void;
  /**
   * Told when a browser has been approved as an administrator without a code, since no client was one, as on a new installation. Without it, the first browser waits like all
   * others.
   */
  onFirstBrowserApproved?(name: string, address: string): void;
  /** The SQLite file with the saved data. The history is in another one beside it. A test hub that is started later with the same file continues from it. */
  file?: string;
  /**
   * The names of plugins that are to have an object, as if they were installed. The test runs the plugins itself. A plugin given
   * as `{ name, hasServer: true }` says that it has a plugin server, as `server` of its object shows.
   * With an empty list, those that were installed when the same file was last used are not any more.
   */
  plugins?: readonly (string | { name: string; hasServer?: boolean })[];
  /** The secret of those plugins. Without it, a test cannot connect as one while clients have to be approved. */
  pluginSecret?: string;
  /** What an app decides about what clients may do. */
  access?: AppAccess;
  /** Shorter times than in daily use, so that a test does not have to wait for the real ones. */
  times?: Partial<HubTimes>;
}

/** Starts the real hub and Core DB. Unless the options say otherwise, everything is in memory and every client is approved. */
export async function startTestHub({ approveAll = true, file, plugins, pluginSecret, times, access, showAdministratorCode, onFirstBrowserApproved }: TestHubOptions = {}): Promise<TestHub> {
  const coreDb = createCoreDb({ file, historyFile: file && `${file}.history` });
  const hub = startHub({ coreDb, port: 0, approveAll, times, access, showAdministratorCode, onFirstBrowserApproved });
  const described = plugins?.map((plugin) => (typeof plugin === "string" ? { name: plugin } : plugin)).map(({ name, hasServer }) => ({ name, title: name, hasServer }));
  if (pluginSecret !== undefined) for (const { name } of described ?? []) hub.admitPlugin(name, pluginSecret);
  if (described) {
    const objects = await announcePluginObjects(hub, described.map(({ name }) => name));
    for (const plugin of described) await objects.announce(plugin);
  }
  await startNotifications({ hub, coreDb });
  const clients: Client[] = [];
  /** Connected when it is needed the first time. */
  let administrator: Promise<Client> | undefined;

  const connectAdministrator = () => (administrator ??= makeAdministrator());

  async function makeAdministrator(): Promise<Client> {
    const name = "test-administrator";
    const client = await connect({ url: hub.url, name, secret: "made-up", onWaiting: async (_, enter) => enter(await createAdministratorCode(coreDb)) });
    clients.push(client);
    // Whoever is approved without asking is no administrator.
    if (approveAll) await hub.patch(`client/${name}`, { outputs: { waiting: { value: false }, role: { value: administratorRole }, administrator: { value: true } } });
    return client;
  }

  return {
    url: hub.url,
    async connect(name, options) {
      const client = await connect({ url: hub.url, name, ...options });
      clients.push(client);
      return client;
    },
    connectAdministrator,
    createAdministratorCode: () => createAdministratorCode(coreDb),
    async configure(id, config) {
      const client = await connectAdministrator();
      // The owner takes it over when it announces it.
      if ((await coreDb.get(id)) === undefined) await coreDb.set({ id, data: { type: ["plugin-configuration@1"] }, from: id.slice(0, id.indexOf("/")) });
      await client.patch(id, { config });
    },
    subscriptions: hub.subscriptions,
    queries: coreDb.openQueries,
    async stop() {
      for (const client of clients) client.close();
      await hub.stop();
      await coreDb.close();
    },
  };
}
