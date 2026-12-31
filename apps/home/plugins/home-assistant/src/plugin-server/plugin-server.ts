import type { Client } from "@f1/sdk";
import { sendCameraVideo } from "./camera-video.ts";
import { createDevices, type ForgottenOutput } from "./devices.ts";
import { createEarlierHistory } from "./earlier-history.ts";
import { createEntityPorts, noContact, type CameraVideo, type EntityPorts, type KnownAboutEntity } from "./entity-ports.ts";
import type { EntityState } from "./entity-states.ts";
import type { CallService } from "./entity-parts.ts";
import { followHome } from "./follow-home.ts";
import { connectToHomeAssistant, WrongSettingsError, type ConnectionTimes, type HomeAssistantConnection } from "./home-assistant-connection.ts";
import type { Registry } from "./registry.ts";
import { lastKnown, type LastKnown } from "./last-known.ts";
import { followSettings, readSettings, type Settings } from "./settings.ts";

/** In milliseconds. Tests use shorter ones. */
export interface PluginTimes extends ConnectionTimes {
  /** The pause before the first attempt to connect again. Each of the following is twice as long, up to a minute. */
  retryAfter: number;
  /** The shortest time between two readings of the lists of entities, devices and areas. */
  rereadAfter: number;
  /** How long Home Assistant is left alone after each answer about history, as a multiple of how long that took, so that it has time for others. */
  historyRest: number;
}

const longestPause = 60_000;
const noConnection = "No connection to Home Assistant";

export interface PluginServerOptions {
  /** The client that owns the objects. */
  f1: Client;
  times?: Partial<PluginTimes>;
}

/** What an output was last, as F1 has recorded it. */
interface Remembered {
  about: ForgottenOutput;
  last: LastKnown;
}

/** The attempts to follow the home with the same settings, one after another. */
interface Following {
  /** The settings have changed, or the plugin has been stopped. */
  isOver: boolean;
  connection?: HomeAssistantConnection;
  nextAttempt?: Timer;
}

/**
 * Shows everything in a Home Assistant installation as live objects, and follows it until `stop` is called.
 * It sets an entity or presses a button when somebody asks for it, and never changes anything unasked. Where
 * Home Assistant is comes from the configuration, and it connects again when that is changed. When there is no connection,
 * the objects stay, the plugin's own object says why, and it tries again by itself.
 */
export interface PluginServer {
  /** Finished when all objects have been announced for the first time. */
  readonly ready: Promise<void>;
  stop(): void;
}

export function startPluginServer({ f1, times = {} }: PluginServerOptions): PluginServer {
  const { retryAfter = 1000, rereadAfter = 1000, historyRest = 1, ...connectionTimes } = times;
  /**
   * Every entity that Home Assistant has told about, with what it has as ports. Only an entity that belongs to
   * a device is shown, on that device, so an entity without one has nothing to show and no object.
   */
  const entities = new Map<string, EntityPorts>();
  const earlierHistory = () =>
    createEarlierHistory({
      command(...asked) {
        if (!following?.connection) throw new Error(noConnection);
        return following.connection.command(...asked);
      },
      stateOf: (entityId) => entities.get(entityId)?.state,
      lastKnown: (address, before) => lastKnown(f1, address, before),
      rest: historyRest,
    });
  const devices = createDevices(f1, earlierHistory());
  const ready = Promise.withResolvers<void>();
  let registry: Registry;
  let following: Following | undefined;
  /** What the plugin's own object says. Nothing yet, and an earlier plugin server can have left something there. */
  let shown: { reason: string | undefined } | undefined;
  let isStopped = false;

  /** The lists have changed, so the device of each entity may be different. */
  function showRegistry(latest: Registry) {
    registry = latest;
    devices.show(registry);
  }

  function showState(entityId: string, state: EntityState | undefined) {
    if (!state) {
      forget(entityId);
      return;
    }
    const entity = entities.get(entityId);
    if (entity) changeEntity(entityId, entity, { state, trouble: undefined });
    else {
      const created = createEntityPorts(entityId, { state }, callService, () => devices.setPorts(entityId, created.ports), video);
      entities.set(entityId, created);
      devices.setPorts(entityId, created.ports);
    }
  }

  /** Tells the device what has changed in an entity, so that its ports are shown as they are now. */
  function changeEntity(entityId: string, entity: EntityPorts, changes: Partial<KnownAboutEntity>) {
    entity.update(changes);
    devices.setPorts(entityId, entity.ports);
  }

  function forget(entityId: string) {
    entities.delete(entityId);
    devices.setPorts(entityId, undefined);
  }

  /** The connection can be another one than when the device was announced. */
  const callService: CallService = async (...call) => {
    if (!following?.connection) throw new Error(noConnection);
    return following.connection.callService(...call);
  };

  /** Whether an administrator has turned on Show video. */
  let showsVideo = false;
  const video: CameraVideo = {
    isShown: () => showsVideo,
    async send(entityId, stream) {
      if (!following?.connection) throw new Error(noConnection);
      return sendCameraVideo(following.connection, entityId, stream);
    },
  };

  /** Follows the home until the connection is lost, and returns the reason. Fails if it cannot connect. */
  async function followOnce(settings: Settings, following: Following): Promise<string> {
    const lost = Promise.withResolvers<string>();
    const connection = await connectToHomeAssistant({ ...settings, times: connectionTimes, onEnd: lost.resolve });
    following.connection = connection;
    if (following.isOver) return "It is not wanted any longer";
    // While Home Assistant is starting, its entities appear little by little. The others must not disappear yet.
    const missing = new Set(entities.keys());
    // The devices are shown only once the states are known, since a device announced without its ports would lose
    // the inputs that somebody has set, such as a lamp that was asked to be on before the plugin restarted.
    let hasStates = false;
    /** Finished when the devices are shown for the first time. */
    let showing: Promise<void> | undefined;
    let remembered: Remembered[] = [];
    const firstReading = followHome(connection, {
      rereadAfter,
      onRegistry(latest) {
        if (hasStates) showRegistry(latest);
        else registry = latest;
      },
      onStates(states) {
        for (const [entityId, state] of states) {
          missing.delete(entityId);
          showState(entityId, state);
        }
        showing ??= rememberFromF1(registry).then((found) => {
          if (following.isOver) return;
          remembered = found;
          hasStates = true;
          showRegistry(registry);
        });
      },
      onStarted() {
        for (const entityId of missing) forget(entityId);
      },
      onFailure: lost.resolve,
    });
    await Promise.race([firstReading, lost.promise.then((reason) => Promise.reject(new Error(reason)))]);
    await showing;
    if (following.isOver) return "It is not wanted any longer";
    for (const entityId of missing) {
      const entity = entities.get(entityId);
      if (entity) changeEntity(entityId, entity, { trouble: noContact });
    }
    showConnection(undefined);
    ready.resolve();
    // It is not worth a new connection when it fails. Home Assistant says it itself later.
    rememberChanges(remembered, following).catch((error: Error) => console.error(`Home Assistant plugin: Whether the values that it does not say have changed was not found: ${error.message}`));
    return lost.promise;
  }

  /**
   * What Home Assistant does not say now, such as the colour temperature of a lamp that is off or a sensor without contact, is not known to a plugin that has just
   * started. F1 has recorded what it was last, and gets it back with its own time, so that it sees that there was no gap. Returns what was found. The devices are held back until `showRegistry`.
   */
  async function rememberFromF1(registry: Registry): Promise<Remembered[]> {
    devices.prepare(registry);
    const now = Date.now();
    const found = await Promise.all(devices.forgotten().map(async (about) => ({ about, last: await lastKnown(f1, about.address, now).catch(() => undefined) })));
    return found.flatMap(({ about, last }) => {
      if (!last) return [];
      remember(about, last);
      return [{ about, last }];
    });
  }

  /** Asks Home Assistant whether any of it has changed since F1 last knew it, such as while F1 was not running. */
  async function rememberChanges(remembered: readonly Remembered[], following: Following): Promise<void> {
    const ask = earlierHistory();
    const now = Date.now();
    for (const { about, last } of remembered) {
      let latest: { value: unknown; ts: number } = last;
      for (let from = last.until ?? now; from < now; ) {
        const { entries, to = now } = await ask({ ...about, period: { from, to: now } });
        if (following.isOver) return;
        for (const entry of entries) if ("value" in entry && !Bun.deepEquals(entry.value, latest.value)) latest = { value: entry.value, ts: entry.ts };
        from = to;
      }
      if (latest !== last) remember(about, latest);
    }
  }

  function remember({ entityId, port }: Remembered["about"], { value, ts }: { value: unknown; ts: number }) {
    const entity = entities.get(entityId);
    if (!entity) return;
    entity.remember(port, { value, ts });
    devices.setPorts(entityId, entity.ports);
  }

  /** Says on the devices that there is no connection, and on the plugin's own object why, or that all is well again. */
  function showConnection(reason: string | undefined) {
    devices.setTrouble(reason && noConnection);
    if (shown && shown.reason === reason) return;
    shown = { reason };
    showPluginProblem(f1, reason);
  }

  async function keepFollowing(settings: Settings, following: Following) {
    let failures = 0;
    while (!following.isOver) {
      const { reason, isFinal } = await followOnce(settings, following).then(
        (reason) => {
          failures = 0;
          return { reason, isFinal: false };
        },
        (error: Error) => ({ reason: error.message, isFinal: error instanceof WrongSettingsError }),
      );
      following.connection?.close();
      if (following.isOver) return;
      showConnection(reason);
      // Home Assistant can shut out a computer that fails to log in again and again.
      if (isFinal) return;
      const pause = Math.min(retryAfter * 2 ** failures++, longestPause);
      await new Promise<void>((resolve) => (following.nextAttempt = setTimeout(resolve, pause)));
    }
  }

  function stopFollowing() {
    if (!following) return;
    following.isOver = true;
    clearTimeout(following.nextAttempt);
    following.connection?.close();
  }

  followSettings(f1, (configured) => {
    if (isStopped) return;
    stopFollowing();
    following = undefined;
    let settings: Settings;
    try {
      settings = readSettings(configured);
    } catch (error) {
      return showConnection((error as Error).message);
    }
    showsVideo = settings.showsVideo;
    following = { isOver: false };
    void keepFollowing(settings, following);
  });
  return {
    ready: ready.promise,
    stop() {
      isStopped = true;
      stopFollowing();
    },
  };
}

/** Tells the user what is wrong with the plugin as a whole, on its own object and in the console. */
function showPluginProblem(f1: Client, problem: string | undefined): void {
  if (problem !== undefined) console.error(`Home Assistant plugin: ${problem}`);
  f1.plugin.patch({ outputs: { error: { value: problem === undefined ? [] : [problem] } } });
}
