import type { Client } from "@f1/sdk";
import { createDevices } from "./devices.ts";
import { announceEntity, noContact, type EntityObject } from "./entity-object.ts";
import type { EntityState } from "./entity-states.ts";
import type { CallService } from "./light.ts";
import { followHome } from "./follow-home.ts";
import { connectToHomeAssistant, WrongSettingsError, type ConnectionTimes, type HomeAssistantConnection } from "./home-assistant-connection.ts";
import { tagsOfEntity, type Registry } from "./registry.ts";
import type { Settings } from "./settings.ts";

/** In milliseconds. Tests use shorter ones. */
export interface PluginTimes extends ConnectionTimes {
  /** The pause before the first attempt to connect again. Each of the following is twice as long, up to a minute. */
  retryAfter: number;
  /** The shortest time between two readings of the lists of entities, devices and areas. */
  rereadAfter: number;
}

const longestPause = 60_000;
const noConnection = "No connection to Home Assistant";

export interface PluginServerOptions extends Settings {
  /** The client that owns the objects. */
  f1: Client;
  times?: Partial<PluginTimes>;
}

/**
 * Shows everything in a Home Assistant installation as live objects, and follows it until `stop` is called.
 * It switches a lamp when somebody asks for it, and never changes anything else. When there is no connection,
 * the objects stay, the plugin's own object says why, and it tries again by itself.
 */
export interface PluginServer {
  /** Finished when all objects have been announced for the first time. */
  readonly ready: Promise<void>;
  stop(): void;
}

export function startPluginServer({ f1, address, token, times = {} }: PluginServerOptions): PluginServer {
  const { retryAfter = 1000, rereadAfter = 1000, ...connectionTimes } = times;
  const objects = new Map<string, EntityObject>();
  const devices = createDevices(f1);
  const ready = Promise.withResolvers<void>();
  let registry: Registry;
  let connection: HomeAssistantConnection | undefined;
  let nextAttempt: Timer | undefined;
  /** What the plugin's own object says. Nothing yet, and an earlier plugin server can have left something there. */
  let shown: { reason: string | undefined } | undefined;
  let isStopped = false;

  const tagsOf = (entityId: string) => ({ ...tagsOfEntity(registry, entityId), ...devices.tagsOf(entityId) });

  function showRegistry(latest: Registry) {
    registry = latest;
    devices.show(registry);
    for (const [entityId, object] of objects) object.update({ registryTags: tagsOf(entityId) });
  }

  function showState(entityId: string, state: EntityState | undefined) {
    const object = objects.get(entityId);
    if (!state) remove(entityId);
    else if (object) object.update({ state, trouble: undefined });
    else objects.set(entityId, announceEntity(f1, entityId, { state, registryTags: tagsOf(entityId) }, callService));
  }

  /** The connection can be another one than when the lamp was announced. */
  const callService: CallService = async (service, entityId) => {
    if (!connection) throw new Error(noConnection);
    return connection.callService(service, entityId);
  };

  function remove(entityId: string) {
    objects.get(entityId)?.remove();
    objects.delete(entityId);
  }

  /** Follows the home until the connection is lost, and returns the reason. Fails if it cannot connect. */
  async function followOnce(): Promise<string> {
    const lost = Promise.withResolvers<string>();
    connection = await connectToHomeAssistant({ address, token, times: connectionTimes, onEnd: lost.resolve });
    if (isStopped) return "The plugin has been stopped";
    // While Home Assistant is starting, its entities appear little by little. The others must not disappear yet.
    const missing = new Set(objects.keys());
    await followHome(connection, {
      rereadAfter,
      onRegistry: showRegistry,
      onStates(states) {
        for (const [entityId, state] of states) {
          missing.delete(entityId);
          showState(entityId, state);
        }
      },
      onStarted: () => missing.forEach(remove),
      onFailure: lost.resolve,
    });
    for (const entityId of missing) objects.get(entityId)?.update({ trouble: noContact });
    showConnection(undefined);
    ready.resolve();
    return lost.promise;
  }

  /** Says on every object that there is no connection, and on the plugin's own object why, or that all is well again. */
  function showConnection(reason: string | undefined) {
    if (reason !== undefined) for (const object of objects.values()) object.update({ trouble: noConnection });
    devices.setTrouble(reason && noConnection);
    if (shown && shown.reason === reason) return;
    shown = { reason };
    showPluginProblem(f1, reason);
  }

  async function keepFollowing() {
    let failures = 0;
    while (!isStopped) {
      const { reason, isFinal } = await followOnce().then(
        (reason) => {
          failures = 0;
          return { reason, isFinal: false };
        },
        (error: Error) => ({ reason: error.message, isFinal: error instanceof WrongSettingsError }),
      );
      connection?.close();
      if (isStopped) return;
      showConnection(reason);
      // Home Assistant can shut out a computer that fails to log in again and again.
      if (isFinal) return;
      const pause = Math.min(retryAfter * 2 ** failures++, longestPause);
      await new Promise<void>((resolve) => (nextAttempt = setTimeout(resolve, pause)));
    }
  }

  void keepFollowing();
  return {
    ready: ready.promise,
    stop() {
      isStopped = true;
      clearTimeout(nextAttempt);
      connection?.close();
    },
  };
}

/** Tells the user what is wrong with the plugin as a whole, on its own object and in the console. */
export function showPluginProblem(f1: Client, problem: string | undefined): void {
  if (problem !== undefined) console.error(`Home Assistant plugin: ${problem}`);
  f1.plugin.patch({ outputs: { error: { value: problem === undefined ? [] : [problem] } } });
}
