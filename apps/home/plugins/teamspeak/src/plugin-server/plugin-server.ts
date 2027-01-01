import type { Client } from "@f1/sdk";
import { onTheServer } from "./on-the-server.ts";
import { connectToQuery, ShutOutError, WrongSettingsError, type QueryConnection, type QueryTimes } from "./query-connection.ts";
import { followSettings, readSettings, type Configured, type Settings } from "./settings.ts";
import { createShownObjects, type ShownObjects } from "./shown-objects.ts";

/** In milliseconds. Tests use shorter ones. */
export interface PluginTimes extends QueryTimes {
  /** The pause before the first attempt to connect again. Each of the following is twice as long, up to a minute. */
  retryAfter: number;
  /** How often everything is read although the server has told nothing. It also discovers a server that is gone, and keeps the connection open. */
  rereadEvery: number;
}

const usualTimes: PluginTimes = { commandEvery: 350, answerWithin: 10_000, retryAfter: 1000, rereadEvery: 60_000 };
const longestPause = 60_000;

export interface PluginServerOptions {
  /** The client that owns the objects. */
  f1: Client;
  times?: Partial<PluginTimes>;
}

/** The attempts to follow the server with the same settings, one after another. */
interface Following {
  /** The settings have changed, or the plugin has been stopped. */
  isOver: boolean;
  connection?: QueryConnection;
  nextAttempt?: Timer;
}

/**
 * Shows a TeamSpeak 3 server and its channels as live objects, and follows them until `stop` is called. It only reads. Where the
 * server is comes from the configuration, and it connects again when that is changed. When there is no contact, the
 * objects stay, the plugin's own object says why, and it tries again by itself.
 */
export interface PluginServer {
  stop(): void;
}

export function startPluginServer({ f1, times: givenTimes = {} }: PluginServerOptions): PluginServer {
  const times = { ...usualTimes, ...givenTimes };
  /** There are none until it is known where the server is, since not everybody has one. */
  let objects: ShownObjects | undefined;
  let following: Following | undefined;
  let isStopped = false;
  /** What the plugin's own object says. Nothing yet, and an earlier plugin server can have left something there. */
  let shownProblem: string | undefined | null = null;

  function showProblem(problem: string | undefined) {
    if (problem === shownProblem) return;
    shownProblem = problem;
    showPluginProblem(f1, problem);
  }

  /** Follows the server until the connection is lost, and then fails with the reason. `onContact` is called when all has been read once. */
  async function follow(settings: Settings, shown: ShownObjects, following: Following, onContact: () => void): Promise<never> {
    const lost = Promise.withResolvers<never>();
    // It can be lost while nobody waits for it.
    lost.promise.catch(() => {});
    let hasNews = Promise.withResolvers<void>();
    const connection = await connectToQuery({ ...settings, times, onNotification: () => hasNews.resolve(), onEnd: lost.reject });
    following.connection = connection;
    if (following.isOver) connection.close();
    // Before the first reading, so that nothing is missed between them.
    await connection.read("servernotifyregister event=server");
    await connection.read("servernotifyregister event=channel id=0");
    while (true) {
      hasNews = Promise.withResolvers<void>();
      // One at a time, and what happens meanwhile is read in the next round.
      const [server, channels, people] = [await connection.read("serverinfo"), await connection.read("channellist"), await connection.read("clientlist")];
      shown.show(onTheServer(server, channels, people));
      onContact();
      let waiting: Timer | undefined;
      const longEnough = new Promise<void>((resolve) => (waiting = setTimeout(resolve, times.rereadEvery)));
      await Promise.race([hasNews.promise, longEnough, lost.promise]).finally(() => clearTimeout(waiting));
    }
  }

  async function keepFollowing(settings: Settings, shown: ShownObjects, following: Following) {
    let failures = 0;
    while (!following.isOver) {
      const error = await follow(settings, shown, following, () => {
        failures = 0;
        showProblem(undefined);
      }).catch((error: Error) => error);
      following.connection?.close();
      if (following.isOver) return;
      shown.lost();
      showProblem(error.message);
      // The server shuts out an address that fails to log in again and again.
      if (error instanceof WrongSettingsError) return;
      const pause = error instanceof ShutOutError ? error.waitFor : Math.min(times.retryAfter * 2 ** failures++, longestPause);
      await new Promise<void>((resolve) => (following.nextAttempt = setTimeout(resolve, pause)));
    }
  }

  function stopFollowing() {
    if (!following) return;
    following.isOver = true;
    clearTimeout(following.nextAttempt);
    following.connection?.close();
  }

  function useSettings(configured: Configured) {
    if (isStopped) return;
    stopFollowing();
    // It can be another server now, and those who were on the one before have not left.
    objects?.lost();
    let settings: Settings;
    try {
      settings = readSettings(configured);
    } catch (error) {
      return showProblem((error as Error).message);
    }
    objects ??= createShownObjects(f1);
    following = { isOver: false };
    void keepFollowing(settings, objects, following);
  }

  followSettings(f1, useSettings);
  return {
    stop() {
      isStopped = true;
      stopFollowing();
    },
  };
}

/** Tells the user what is wrong with the plugin as a whole, on its own object and in the console. */
function showPluginProblem(f1: Client, problem: string | undefined): void {
  if (problem !== undefined) console.error(`TeamSpeak plugin: ${problem}`);
  f1.plugin.patch({ outputs: { error: { value: problem === undefined ? [] : [problem] } } });
}
