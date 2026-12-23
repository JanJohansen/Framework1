import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startPluginServer, type PluginTimes } from "../src/plugin-server/plugin-server.ts";
import { startFakeHomeAssistant, type FakeHome, type FakeHomeAssistant } from "./fake-home-assistant.ts";
import { waitUntil } from "./wait-until.ts";

/** An object that a test follows. */
export interface FollowedObject {
  readonly data: LiveObject | undefined;
  until(condition: (object: LiveObject | undefined) => boolean): Promise<void>;
}

/** The plugin with a made-up home at one end, and a hub with a browser at the other. */
export interface RunningPlugin {
  hub: TestHub;
  home: FakeHomeAssistant;
  /** The client that the plugin uses. */
  f1: Client;
  browser: Client;
  /** The object as it is now. The ID is that of the entity. */
  read(entityId: string): Promise<LiveObject>;
  /** Follows an object, so that a test can wait for it to look a certain way. */
  follow(entityId: string): Promise<FollowedObject>;
  stop(): Promise<void>;
}

/** Short enough to wait for. */
export const shortTimes: Partial<PluginTimes> = { retryAfter: 2, rereadAfter: 20 };

/** Finished when the objects of the home are there. */
export async function runPlugin(madeUp: FakeHome): Promise<RunningPlugin> {
  const hub = await startTestHub({ plugins: ["home-assistant"] });
  const browser = await hub.connect("browser-1");
  const home = startFakeHomeAssistant(madeUp);
  const f1 = await hub.connect("home-assistant");
  const plugin = startPluginServer({ f1, address: home.address, token: home.token, times: shortTimes });
  await plugin.ready;
  // The hub answers in order, so it has handled what was sent before.
  await f1.get("nobody/nothing").catch(() => {});

  return {
    hub,
    home,
    f1,
    browser,
    read: (entityId) => browser.get(`home-assistant/${entityId}` as const) as Promise<LiveObject>,
    async follow(entityId) {
      const subscription = browser.subscribe(`home-assistant/${entityId}` as const);
      const latest = () => subscription.data as LiveObject | undefined;
      await subscription.ready;
      return {
        get data() {
          return latest();
        },
        until: (condition) => waitUntil(() => condition(latest())),
      };
    },
    async stop() {
      plugin.stop();
      await home.stop();
      await hub.stop();
    },
  };
}
