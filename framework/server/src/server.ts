import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { administratorsAreTold, announceApp, fixedPlugins, preparePlugins, startBackups, startDiskWatch, startHub, startNotifications, startUpdates, type Backup, type Backups, type BackupsOptions, type BackupTimes, type DiskTimes, type DiskWatch, type HubOptions, type HubTimes, type InstalledPlugin, type PluginSource, type PluginTimes, type RestoreOutcome, type UpdateSource, type UpdateTimes } from "@f1/core";
import { isDiskFull, replaceSaved, restorePluginFiles } from "@f1/core-db";
import { appFilesOf, codeCommandOf, describeApp, type AppOnPage } from "./app-files.ts";
import type { App } from "./app.ts";
import { openCoreDb, savedFile } from "./data-folder.ts";
import { servePageFiles } from "./page-files.ts";
import type { Supervisor } from "./supervisor.ts";

export interface ServerOptions {
  /** What the app says about itself. A test that is not about it leaves it out. */
  app?: AppOnPage;
  /** 0 picks a free port. */
  port: number;
  /** Names that the page may be opened by on other devices, besides the IP address, such as one that the router gives this computer. */
  names?: readonly string[];
  /** The name or the IP address of a proxy that gives F1 HTTPS at `names`. */
  proxy?: string;
  /** Whether F1 is in a container, whose own network addresses lead nowhere from other devices. */
  isInContainer?: boolean;
  /** Where they come from. A test can also give them as they are. */
  plugins: ServerPlugins | readonly InstalledPlugin[];
  /** Plugins that have got another name, by the one that they had. */
  renamedPlugins?: App["renamedPlugins"];
  /** What the app decides about what clients may do. */
  access?: App["access"];
  /** The folder with what must survive a restart, such as which clients are approved. It is made if it does not exist. */
  dataFolder: string;
  /** The folder with the backups. Without it, they are in `backups` in the data folder. */
  backupFolder?: string;
  /** The folder with the finished web page. Without it, the page comes from somewhere else, such as Vite. */
  pageFolder?: string;
  /** The folder with the finished UI of the app, and of plugins that are given as they are. */
  uiFolder?: string;
  /** For restarting F1 with a new version from the page. Without it, nobody is told that there is one. */
  updates?: UpdateSource;
  /** Shows a new administrator code to whoever has the computer, when a browser waits and no other can let it in. Without it, no code is made. */
  showAdministratorCode?(code: string): void;
  /**
   * Told when a browser has been approved as an administrator without a code, since no client was one, as on a new installation. Without it, the first browser waits like all
   * others.
   */
  onFirstBrowserApproved?(name: string, address: string): void;
  /** Keeps the log of F1. Without it, nobody can read the log on the page. */
  supervisor?: Pick<Supervisor, "log" | "write">;
  /** Shorter times than in daily use, so that a test does not have to wait for the real ones. */
  times?: Partial<HubTimes & PluginTimes & BackupTimes & UpdateTimes & DiskTimes>;
  /** The disk that a test makes up. Without it, F1 uses the one with the data folder. */
  disk?: MadeUpDisk;
}

/** A disk that is full when a test says so. */
export interface MadeUpDisk {
  freeBytes(): Promise<number>;
  /** Called before something is saved in the database, and throws what a full disk gives. */
  beforeSaving(): void;
}

/** Plugins whose finished UI the server gives to the page. */
export interface ServerPlugins extends PluginSource {
  /** `uiFolder` is the one that `ui` is in, under `/plugins/`. It is left out when somebody else serves it. */
  install(name: string): Promise<InstalledPlugin & { uiFolder?: string }>;
}

const unnamedApp: AppOnPage = { name: "f1", title: "Framework1", shortTitle: "F1" };

/** Everything that F1 consists of on this computer: the Core DB, the hub, the plugins, the backups and the page. */
export interface Server {
  /** Where to open the page on this computer. */
  readonly address: string;
  /** Where to open it on other devices in the home. There is one for each name that is chosen, and for each network that the computer is on. */
  readonly networkAddresses: readonly string[];
  /** The hub, for something else that serves the page. */
  readonly hubUrl: string;
  /** Finished when all plugin processes have ended and everything is saved. */
  stop(): Promise<void>;
}

/** Fails with an error that `isDiskFull` recognizes when nothing can be saved. F1 does not run then, since it would lose every change. */
export async function startServer(options: ServerOptions): Promise<Server> {
  let running = await startParts(options, options.port, restartWith);
  const { port } = running;
  let hasStopped = false;
  /** Putting back a backup, one after the other. */
  let restarting: Promise<void> = Promise.resolve();

  /** Everything is stopped while the file is replaced. The address is the same afterwards, so pages and other clients connect again by themselves. */
  function restartWith(copy: string, backup: Backup) {
    restarting = restarting.then(async () => {
      if (hasStopped) return;
      // The latest values can be missing when the disk is full. What is restored replaces most of them.
      await running.stop().catch((error) => {
        if (!isDiskFull(error)) throw error;
      });
      let outcome: RestoreOutcome = { restored: backup };
      try {
        replaceSaved(savedFile(options.dataFolder, backup.part), copy);
      } catch (error) {
        outcome = { problem: `The backup could not be restored, and nothing has been changed. ${error instanceof Error ? error.message : error}` };
      }
      running = await startParts(options, port, restartWith, outcome);
    });
  }

  return {
    address: `http://localhost:${port}`,
    networkAddresses: [
      ...(options.names ?? []).map((name) => (options.proxy === undefined ? `http://${name}:${port}` : `https://${name}`)),
      ...(options.isInContainer ? [] : ownNetworkAddresses()).map((address) => `http://${address}:${port}`),
    ],
    hubUrl: running.hubUrl,
    async stop() {
      hasStopped = true;
      await restarting;
      await running.stop();
    },
  };
}

/** What is stopped and started again when a backup is put back. */
async function startParts({ app = unnamedApp, names, proxy, isInContainer, plugins: given, dataFolder, backupFolder, pageFolder, uiFolder, updates, times, renamedPlugins, access, showAdministratorCode, onFirstBrowserApproved, supervisor, disk }: ServerOptions, port: number, restartWith: BackupsOptions["restartWith"], outcome?: RestoreOutcome) {
  const pluginFiles = resolve(dataFolder, "plugin-files");
  // Before anything uses them. F1 starts anyway when it fails, and tries again the next time.
  await restorePluginFiles(savedFile(dataFolder, "framework1"), pluginFiles).catch(console.error);
  let diskWatch: DiskWatch | undefined;
  const coreDb = openCoreDb(dataFolder, { withHistory: true, renamedPlugins, beforeSaving: disk?.beforeSaving, onDiskFull: () => diskWatch?.couldNotSave() });
  // Before anybody can connect and any plugin has started, so that this is the only thing in the log.
  await coreDb.trySaving().catch(async (error) => {
    await coreDb.close().catch(() => {});
    throw error;
  });
  const pageFiles = servePageFiles({ app: appFilesOf({ ...app, administratorCodeCommand: codeCommandOf(app, isInContainer) }), pageFolder, uiFolder });
  /** Otherwise somebody else serves the page, or there is none. */
  let hasPage = pageFolder !== undefined || uiFolder !== undefined;
  const source: ServerPlugins = isSource(given) ? given : fixedPlugins(given);
  // Before anybody can connect, since a UI may have to be compiled.
  const prepared = await preparePlugins(coreDb, {
    ...source,
    async install(name) {
      const { uiFolder: folder, ...plugin } = await source.install(name);
      if (folder !== undefined && plugin.ui !== undefined) {
        pageFiles.addUi(folder, plugin.ui);
        hasPage = true;
      }
      return plugin;
    },
  });
  let backups: Backups | undefined;
  const respond: HubOptions["respond"] = (request, keepOpen) => backups?.respond(request, keepOpen) ?? (hasPage ? pageFiles.respond(request) : undefined);
  const hub = startHub({ coreDb, isOpenToNetwork: true, names, proxy, port, respond, showAdministratorCode, onFirstBrowserApproved, access, times });
  await announceApp(hub, describeApp(app), supervisor?.log);
  const notifications = await startNotifications({ hub, coreDb });
  await administratorsAreTold(hub.becameGuests, notifications);
  diskWatch = await startDiskWatch({ hub, coreDb, folder: resolve(dataFolder), title: app.title, notifications, freeBytes: disk?.freeBytes, times });
  const plugins = await prepared.start({ hub, filesFolder: pluginFiles, times, notifications, writeLine: supervisor?.write });
  backups = await startBackups({ hub, coreDb, folder: resolve(backupFolder ?? `${dataFolder}/backups`), pluginFiles, temporaryFolder: `${dataFolder}/temporary`, restartWith, outcome, notifications, times });
  const updating = updates && (await startUpdates({ ...updates, title: app.title, hub, notifications, times }));
  return {
    port: Number(new URL(hub.url).port),
    hubUrl: hub.url,
    async stop() {
      updating?.stop();
      diskWatch?.stop();
      await backups.stop();
      await plugins.stop();
      await hub.stop();
      await coreDb.close();
    },
  };
}

const isSource = (plugins: ServerOptions["plugins"]): plugins is ServerPlugins => !Array.isArray(plugins);

function ownNetworkAddresses(): string[] {
  const all = Object.values(networkInterfaces()).flatMap((addresses) => addresses ?? []);
  // Those that begin with 169.254 are made up by a computer that has not been given one, and lead nowhere.
  return all.filter(({ family, internal, address }) => family === "IPv4" && !internal && !address.startsWith("169.254.")).map(({ address }) => address);
}
