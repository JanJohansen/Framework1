import type { Client, Described, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startPluginServer, type PluginServer, type PluginTimes } from "../src/plugin-server/plugin-server.ts";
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
  readonly f1: Client;
  browser: Client;
  /** The object as it is now. The ID is that of the entity. */
  read(entityId: string): Promise<LiveObject>;
  /** Follows an object, so that a test can wait for it to look a certain way. */
  follow(entityId: string): Promise<FollowedObject>;
  /** The device that an entity is on, as it is now. The ports of the entity are its outputs and inputs, named by `portName`. */
  readPorts(entityId: string): Promise<LiveObject>;
  /** The outputs, inputs and calls of that device, as its types and its own definition describe them together. Without the output `error`, which F1 gives every object. */
  describePorts(entityId: string): Promise<Described>;
  /** Follows the device that an entity is on. */
  followPorts(entityId: string): Promise<FollowedObject>;
  /** The process of the plugin ends, and a new one has started when `start` is finished. */
  crash(): { start(): Promise<void> };
  stop(): Promise<void>;
}

/** How long an object looks online after its owner has gone, in the hub of these tests. */
export const offlineAfter = 50;

/** Short enough to wait for. */
export const shortTimes: Partial<PluginTimes> = { retryAfter: 2, rereadAfter: 20, historyRest: 0 };

/**
 * Gives each entity of the made-up home that has no registry entry a device of its own. An entity without a
 * device gets no object, so tests about entities use this, and the tests about devices do not.
 */
export function withDeviceForEachEntity(madeUp: FakeHome): FakeHome {
  const registry = madeUp.registry ?? [];
  const registered = new Set(registry.map(({ entity_id }) => entity_id));
  const unregistered = Object.keys(madeUp.entities).filter((entityId) => !registered.has(entityId));
  const newRegistry = [...registry, ...unregistered.map((entityId) => deviceOfEntity(entityId).registry)];
  // A device that an entity refers to, but that the home does not list, is made here as well.
  const listed = new Set((madeUp.devices ?? []).map(({ id }) => id));
  const missing = new Set(newRegistry.map(({ device_id }) => device_id as string | null).filter((id): id is string => !!id && !listed.has(id)));
  return {
    ...madeUp,
    registry: newRegistry,
    devices: [
      ...(madeUp.devices ?? []),
      ...[...missing].map((id) => ({ id, name: null, name_by_user: null, area_id: null, disabled_by: null, identifiers: [] })),
    ],
  };
}

/**
 * The device that `withDeviceForEachEntity` gives an entity. It has no dot, since an address of F1 uses dots for
 * its parts, so `sensor.outside` gets the device `device-sensor-outside`.
 */
export function deviceIdFor(entityId: string): string {
  return `device-${entityId.replace(".", "-")}`;
}

/** An entity with a device of its own, for a test that adds an entity while it runs. */
export function deviceOfEntity(entityId: string) {
  const deviceId = deviceIdFor(entityId);
  return {
    registry: { entity_id: entityId, area_id: null, device_id: deviceId, platform: "test", entity_category: null },
    device: { id: deviceId, name: null, name_by_user: null, area_id: null, disabled_by: null, identifiers: [] },
  };
}

/** Finished when the objects of the home are there. */
export async function runPlugin(madeUp: FakeHome, times: Partial<PluginTimes> = {}): Promise<RunningPlugin> {
  const hub = await startTestHub({ plugins: ["home-assistant"], times: { historyAfter: 20, offlineAfter } });
  const browser = await hub.connect("browser-1");
  const home = startFakeHomeAssistant(madeUp);
  let f1: Client;
  let plugin: PluginServer;
  /** The device of each entity in the made-up registry. An entity without one has no ports. */
  const deviceIdOf = (entityId: string) => madeUp.registry?.find(({ entity_id }) => entity_id === entityId)?.device_id as string;
  async function start() {
    f1 = await hub.connect("home-assistant");
    await hub.configure("home-assistant/connection", { address: home.address, token: home.token });
    plugin = startPluginServer({ f1, times: { ...shortTimes, ...times } });
    await plugin.ready;
    // The hub answers in order, so it has handled what was sent before.
    await f1.get("nobody/nothing").catch(() => {});
  }
  await start();

  return {
    hub,
    home,
    get f1() {
      return f1;
    },
    browser,
    read: (entityId) => browser.get(`home-assistant/${entityId}` as const) as Promise<LiveObject>,
    readPorts: (entityId) => browser.get(`home-assistant/device/${deviceIdOf(entityId)}` as const) as Promise<LiveObject>,
    async describePorts(entityId) {
      const described = await browser.describe(`home-assistant/device/${deviceIdOf(entityId)}` as const);
      const { error: _, ...outputs } = described.outputs;
      return { ...described, outputs };
    },
    async followPorts(entityId) {
      const subscription = browser.subscribe(`home-assistant/device/${deviceIdOf(entityId)}` as const);
      const latest = () => subscription.data as LiveObject | undefined;
      await subscription.ready;
      return {
        get data() {
          return latest();
        },
        until: (condition) => waitUntil(() => condition(latest())),
      };
    },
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
    crash() {
      plugin.stop();
      f1.close();
      return { start };
    },
    async stop() {
      plugin.stop();
      await home.stop();
      await hub.stop();
    },
  };
}
