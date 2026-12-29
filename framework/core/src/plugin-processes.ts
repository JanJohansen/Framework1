import type { Hub } from "./hub.ts";
import type { Notifications } from "./notifications.ts";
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
  /** How long a plugin can be stopped before administrators are notified. One that is back at once is not worth it. */
  notifyAfter: number;
}

const usualTimes: PluginTimes = { connectWithin: 30_000, steadyAfter: 60_000, notifyAfter: 5_000 };
const longestPause = 60_000;

/**
 * The installed plugins, each with a process of its own if it has a plugin server and is not disabled. `startPlugins` starts them and
 * announces an object for each, and `stop` is finished when all the processes have ended. A plugin that crashes or hangs is
 * restarted, and the `error` output of its object says why until it is connected again. One that is disabled is stopped.
 */
export interface PluginProcesses {
  stop(): Promise<void>;
}

export async function startPlugins(hub: Hub, plugins: readonly InstalledPlugin[], times?: Partial<PluginTimes>, notifications?: Notifications): Promise<PluginProcesses> {
  const source = await notifications?.ownSource("stopped-plugins", { name: "Stopped plugins", description: "Notifies administrators when a plugin has stopped and does not come back at once" });
  /** Why each plugin that administrators are notified about has stopped, by its name. */
  const stopped = new Map<string, { title: string; reason: string }>();
  function tellStopped(name: string, title: string, reason: string | undefined) {
    if (reason === undefined ? !stopped.delete(name) : stopped.get(name)?.reason === reason) return;
    if (reason !== undefined) stopped.set(name, { title, reason });
    source?.now([...stopped].map(([key, each]) => ({ key, title: `The plugin ${each.title} has stopped`, text: each.reason, level: "warning", to: ["role:administrator"], about: `plugin/${key}`, leadsTo: "#/admin" })));
  }
  source?.now([]);
  const watched = new Map<string, WatchedPlugin>();
  for (const { name, title, serverFile, uiProblem } of plugins) {
    if (serverFile !== undefined) watched.set(name, watchPlugin(hub, { name, title, serverFile, uiProblem }, { ...usualTimes, ...times }, (reason) => tellStopped(name, title, reason)));
    // Nobody is told the secret, so the name stays reserved.
    else hub.admitPlugin(name, createSecret());
  }
  // The path of the server stays here. The object only says whether there is one.
  const described = plugins.map(({ serverFile, ...plugin }) => ({ ...plugin, hasServer: serverFile !== undefined }));
  const disabled = await announcePlugins(hub, described, (name, isDisabled) => {
    const plugin = watched.get(name);
    if (isDisabled) void plugin?.stop("SIGKILL");
    else plugin?.start();
  });
  for (const [name, { start }] of watched) if (!disabled.has(name)) start();
  return {
    async stop() {
      await Promise.all([...watched.values()].map(({ stop }) => stop()));
    },
  };
}

/** One plugin, which runs from `start` until `stop`, in one process after another if it fails. It can be started again after that. */
interface WatchedPlugin {
  /** Does nothing if it runs already. If it is still stopping, it is started when it has stopped. */
  start(): void;
  /** Finished when its process has ended. `SIGKILL` is for one that may not react to a friendlier signal. */
  stop(signal?: "SIGTERM" | "SIGKILL"): Promise<void>;
}

/** The name of the plugin is reserved for it at once, so that no other client can ask for it. */
function watchPlugin(hub: Hub, { name, title, serverFile, uiProblem }: Omit<InstalledPlugin, "ui"> & { serverFile: string }, { connectWithin, steadyAfter, notifyAfter }: PluginTimes, notify: (reason: string | undefined) => void): WatchedPlugin {
  const secret = createSecret();
  let running: Bun.Subprocess | undefined;
  /** Whether the plugin is to run, which it does not while it waits for a restart. */
  let isWanted = false;
  /** Whether the process has been told to end because the plugin was not wanted, also if it is again. */
  let isEnding = false;
  /** Why F1 has stopped a process that is wanted. */
  let stopReason: string | undefined;
  let failures = 0;
  /** Whether the object of the plugin says why its process has stopped. */
  let showsReason = false;
  let isConnected = false;
  let restarting: Timer | undefined;
  let waitingForConnection: Timer | undefined;
  let becomingSteady: Timer | undefined;
  let notifying: Timer | undefined;
  let latestReason = "";

  hub.admitPlugin(name, secret, {
    connectionsChanged(count) {
      if (!running || isConnected === count > 0) return;
      isConnected = count > 0;
      if (!isConnected) return waitForConnection();
      clearTimeout(waitingForConnection);
      clearTimeout(notifying);
      notifying = undefined;
      becomingSteady = setTimeout(() => {
        failures = 0;
        notify(undefined);
      }, steadyAfter);
      // This comes before anything that the plugin says about itself on the new connection.
      if (showsReason) showReason(undefined);
    },
    stoppedAnswering: () => stopHanging("The plugin did not answer and was stopped"),
  });

  function startProcess() {
    stopReason = undefined;
    isEnding = false;
    running = Bun.spawn([process.execPath, serverFile], {
      // The SDK reads these, so that a plugin does not have to know where F1 is or what it is called.
      env: { ...process.env, F1_ADDRESS: hub.url, F1_NAME: name, F1_SECRET: secret },
      stdio: ["ignore", "inherit", "inherit"],
      windowsHide: true,
      onExit: (_, exitCode, signal) => ended(stopReason ?? `The plugin has stopped (${signal ?? `exit code ${exitCode}`})`),
    });
    waitForConnection();
  }

  function ended(reason: string) {
    running = undefined;
    isConnected = false;
    clearTimeout(waitingForConnection);
    clearTimeout(becomingSteady);
    if (isEnding) {
      showReason(undefined);
      notify(undefined);
      if (isWanted) startProcess();
      return;
    }
    console.error(`${title}: ${reason}`);
    showReason(reason);
    latestReason = reason;
    notifying ??= setTimeout(() => {
      notifying = undefined;
      notify(latestReason);
    }, notifyAfter);
    restarting = setTimeout(startProcess, pauseAfter(failures++));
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
    start() {
      if (isWanted) return;
      isWanted = true;
      failures = 0;
      if (!running) startProcess();
    },
    async stop(signal) {
      if (!isWanted) return void (await running?.exited);
      isWanted = false;
      isEnding = true;
      clearTimeout(restarting);
      clearTimeout(notifying);
      notifying = undefined;
      const last = running;
      // It was waiting to be started again, and the reason for that makes no difference any more.
      if (!last) {
        notify(undefined);
        return showReason(undefined);
      }
      last.kill(signal);
      await last.exited;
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
