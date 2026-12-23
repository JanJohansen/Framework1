import type { Hub } from "./hub.ts";
import { announcePlugins, type PluginDescription } from "./plugin-objects.ts";

export interface InstalledPlugin extends PluginDescription {
  /** The path of its plugin server. Without one, the plugin has no process. */
  serverFile?: string;
}

/** In milliseconds. Tests use shorter ones. */
export interface PluginTimes {
  /** How long the process of a plugin can be without a connection before it counts as hanging. */
  connectWithin: number;
  /** How long a plugin must have been connected before the next failure is a new one, and not the same again. */
  steadyAfter: number;
}

const usualTimes: PluginTimes = { connectWithin: 30_000, steadyAfter: 60_000 };
const longestPause = 60_000;

/**
 * The installed plugins, each with a process of its own if it has a plugin server. `startPlugins` starts them and announces an object
 * for each, and `stop` is finished when all the processes have ended. A plugin that crashes or hangs is
 * restarted, and the `error` output of its object says why until it is connected again.
 */
export interface PluginProcesses {
  stop(): Promise<void>;
}

export async function startPlugins(hub: Hub, plugins: readonly InstalledPlugin[], times?: Partial<PluginTimes>): Promise<PluginProcesses> {
  const watched = plugins.flatMap(({ name, title, serverFile, uiProblem }) => {
    if (serverFile !== undefined) return [watchPlugin(hub, { name, title, serverFile, uiProblem }, { ...usualTimes, ...times })];
    // Nobody is told the secret, so the name stays reserved.
    hub.admitPlugin(name, createSecret());
    return [];
  });
  await announcePlugins(hub, plugins);
  for (const { start } of watched) start();
  return {
    async stop() {
      await Promise.all(watched.map(({ stop }) => stop()));
    },
  };
}

/** One plugin, which runs from `start` until `stop`, in one process after another if it fails. */
interface WatchedPlugin {
  start(): void;
  /** Finished when its process has ended. */
  stop(): Promise<void>;
}

/** The name of the plugin is reserved for it at once, so that no other client can ask for it. */
function watchPlugin(hub: Hub, { name, title, serverFile, uiProblem }: Omit<InstalledPlugin, "ui"> & { serverFile: string }, { connectWithin, steadyAfter }: PluginTimes): WatchedPlugin {
  const secret = createSecret();
  let running: Bun.Subprocess | undefined;
  /** Why F1 has stopped the process itself. */
  let stopReason: string | undefined;
  let failures = 0;
  /** Whether the object of the plugin says why its process has stopped. */
  let showsReason = false;
  let isConnected = false;
  let isStopping = false;
  let restarting: Timer | undefined;
  let waitingForConnection: Timer | undefined;
  let becomingSteady: Timer | undefined;

  hub.admitPlugin(name, secret, {
    connectionsChanged(count) {
      if (!running || isConnected === count > 0) return;
      isConnected = count > 0;
      if (!isConnected) return waitForConnection();
      clearTimeout(waitingForConnection);
      becomingSteady = setTimeout(() => (failures = 0), steadyAfter);
      // This comes before anything that the plugin says about itself on the new connection.
      if (showsReason) showReason(undefined);
    },
    stoppedAnswering: () => stopHanging("The plugin did not answer and was stopped"),
  });

  function start() {
    stopReason = undefined;
    running = Bun.spawn([process.execPath, serverFile], {
      // The SDK reads these, so that a plugin does not have to know where F1 is or what it is called.
      env: { ...process.env, F1_ADDRESS: hub.url, F1_NAME: name, F1_SECRET: secret },
      stdio: ["ignore", "inherit", "inherit"],
      windowsHide: true,
      onExit: (_, exitCode, signal) => restart(stopReason ?? `The plugin has stopped (${signal ?? `exit code ${exitCode}`})`),
    });
    waitForConnection();
  }

  function restart(reason: string) {
    running = undefined;
    isConnected = false;
    clearTimeout(waitingForConnection);
    clearTimeout(becomingSteady);
    if (isStopping) return;
    console.error(`${title}: ${reason}`);
    showReason(reason);
    restarting = setTimeout(start, pauseAfter(failures++));
  }

  /** The SDK connects again within seconds, so a process that is without a connection for long has a problem. */
  function waitForConnection() {
    clearTimeout(becomingSteady);
    clearTimeout(waitingForConnection);
    waitingForConnection = setTimeout(() => stopHanging("The plugin did not connect to Framework1 and was stopped"), connectWithin);
  }

  function stopHanging(reason: string) {
    stopReason = reason;
    // A program that hangs cannot react to a friendlier signal.
    running?.kill("SIGKILL");
  }

  /** Also removes what the plugin has said about itself, which was true only for the process that has stopped. */
  function showReason(reason: string | undefined) {
    showsReason = reason !== undefined;
    hub.showPluginProblems(name, [uiProblem, reason].filter((text) => text !== undefined)).catch(console.error);
  }

  return {
    start,
    async stop() {
      isStopping = true;
      clearTimeout(restarting);
      const last = running;
      last?.kill();
      await last?.exited;
    },
  };
}

/** At once the first time, then 1, 2 and 4 seconds and so on. */
function pauseAfter(earlierFailures: number): number {
  return earlierFailures === 0 ? 0 : Math.min(1000 * 2 ** (earlierFailures - 1), longestPause);
}

function createSecret(): string {
  return crypto.getRandomValues(new Uint8Array(32)).toHex();
}
