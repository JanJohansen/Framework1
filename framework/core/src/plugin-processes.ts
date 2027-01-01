import { mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import type { LogLine } from "./app-object.ts";
import type { Hub } from "./hub.ts";
import { readLines } from "./lines.ts";
import { logProblem } from "./log-problem.ts";
import type { Notifications } from "./notifications.ts";
import type { InstalledPlugin } from "./plugin-source.ts";

/** In milliseconds. Tests use shorter ones. */
export interface PluginTimes {
  /** How long the process of a plugin can be without a connection before it counts as hanging. */
  connectWithin: number;
  /** How long a plugin must have been connected before the next failure is a new one, and not the same again. */
  steadyAfter: number;
  /** How long a plugin can be stopped before administrators are notified. One that is back at once is not worth it. */
  notifyAfter: number;
  /** How long a plugin gets to end by itself when F1 stops. Docker gives all of F1 a minute, and what is saved must still be closed after that. */
  stopWithin: number;
}

const usualTimes: PluginTimes = { connectWithin: 30_000, steadyAfter: 60_000, notifyAfter: 5_000, stopWithin: 10_000 };
const longestPause = 60_000;

/** What is needed to run a plugin. `plugin` is the name of the plugin that it is an instance of, which is its own name for the first one. */
type StartedPlugin = Pick<InstalledPlugin, "name" | "title" | "serverFile" | "uiProblem"> & { plugin: string };

/**
 * The processes of the plugins that are used, one for each that has a plugin server. Get them with `createPluginProcesses`. A plugin that crashes or hangs is
 * restarted, and the `error` output of its object says why until it is connected again.
 */
export interface PluginProcesses {
  /** Reserves the name for the plugin, which `start` then runs. One with this name from before must have been removed. */
  add(plugin: StartedPlugin): void;
  /** Does nothing for a plugin without a plugin server, or one that runs already. */
  start(name: string): void;
  /** Finished when its process has ended. `start` runs it again. */
  stop(name: string): Promise<void>;
  /** Stops it for good. */
  remove(name: string): Promise<void>;
  /** Removes the files of a plugin that does not run any more. */
  forgetFiles(name: string): Promise<void>;
  /** Finished when all have ended. One that takes too long is ended by force, so that F1 can always save and stop. */
  stopAll(): Promise<void>;
}

export interface PluginProcessesOptions {
  hub: Hub;
  /** Each plugin gets a folder in it for files of its own, whose path is in `F1_FILES_FOLDER`. */
  filesFolder: string;
  times?: Partial<PluginTimes>;
  notifications?: Notifications;
  /** Gets each line that a plugin writes, instead of the window of F1. */
  writeLine?: WriteLine;
}

/** Writes a line in the log of F1. */
export type WriteLine = (line: Omit<LogLine, "ts">) => void;

export async function createPluginProcesses({ hub, filesFolder, times, notifications, writeLine }: PluginProcessesOptions): Promise<PluginProcesses> {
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
  const filesOf = (name: string) => `${filesFolder}/${name}`;
  return {
    add({ name, title, plugin, serverFile, uiProblem }) {
      if (serverFile !== undefined) watched.set(name, watchPlugin(hub, { name, title, plugin, serverFile, uiProblem, filesFolder: filesOf(name) }, { ...usualTimes, ...times }, (reason) => tellStopped(name, title, reason), writeLine));
      // Nobody is told the secret, so the name stays reserved.
      else hub.admitPlugin(name, createSecret(), { plugin });
    },
    start: (name) => watched.get(name)?.start(),
    // One that is stopped alone may be one that does not react to a friendlier signal.
    stop: async (name) => watched.get(name)?.stop("SIGKILL"),
    async remove(name) {
      await watched.get(name)?.stop("SIGKILL");
      watched.delete(name);
    },
    // Windows lets go of a file a moment after the process that had it open has ended.
    forgetFiles: (name) => rm(filesOf(name), { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }),
    async stopAll() {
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
function watchPlugin(hub: Hub, { name, title, plugin, serverFile, uiProblem, filesFolder }: StartedPlugin & { serverFile: string; filesFolder: string }, { connectWithin, steadyAfter, notifyAfter, stopWithin }: PluginTimes, notify: (reason: string | undefined) => void, writeLine?: WriteLine): WatchedPlugin {
  const secret = createSecret();
  let running: Bun.Subprocess | undefined;
  /** Finished when `running` has ended and the object of the plugin has been told. */
  let ending = Promise.withResolvers<void>();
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
    plugin,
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
    ending = Promise.withResolvers<void>();
    const { resolve } = ending;
    mkdirSync(filesFolder, { recursive: true });
    const started = Bun.spawn([process.execPath, ...endsWithF1, serverFile], {
      // The SDK reads these, so that a plugin does not have to know where F1 is or what it is called.
      env: { ...process.env, F1_ADDRESS: hub.url, F1_NAME: name, F1_SECRET: secret, F1_FILES_FOLDER: filesFolder },
      stdio: ["ignore", writeLine ? "pipe" : "inherit", writeLine ? "pipe" : "inherit"],
      windowsHide: true,
      onExit(_, exitCode, signal) {
        ended(stopReason ?? `The plugin has stopped (${signal ?? `exit code ${exitCode}`})`);
        resolve();
      },
    });
    running = started;
    if (writeLine) for (const [stream, isError] of [[started.stdout, false], [started.stderr, true]] as const) readLines(stream as ReadableStream<Uint8Array>, (text) => writeLine({ source: `plugin/${name}`, isError, text })).catch(logProblem);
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
    hub.showPluginProblems(name, [uiProblem, reason].filter((text) => text !== undefined)).catch(logProblem);
  }

  return {
    start() {
      if (isWanted) return;
      isWanted = true;
      failures = 0;
      if (!running) startProcess();
    },
    async stop(signal) {
      if (!isWanted) return void (running && (await ending.promise));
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
      const { promise } = ending;
      last.kill(signal);
      const forcing = setTimeout(() => {
        console.error(`${title}: The plugin did not stop within ${Math.round(stopWithin / 1000)} seconds, and has been ended by force`);
        last.kill("SIGKILL");
      }, stopWithin);
      await promise;
      clearTimeout(forcing);
    },
  };
}

/** Windows ends the process of a plugin when F1 is killed, since Bun starts it in a job object. Linux has to be asked to. */
const endsWithF1 = process.platform === "linux" ? ["--preload", `${import.meta.dir}/end-with-f1.ts`] : [];

/** At once the first time, then 1, 2 and 4 seconds and so on. */
function pauseAfter(earlierFailures: number): number {
  return earlierFailures === 0 ? 0 : Math.min(1000 * 2 ** (earlierFailures - 1), longestPause);
}

function createSecret(): string {
  return crypto.getRandomValues(new Uint8Array(32)).toHex();
}
