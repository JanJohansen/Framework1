import { networkInterfaces } from "node:os";
import { startHub, startPlugins, type HubTimes, type InstalledPlugin, type PluginTimes } from "@f1/core";
import { openCoreDb } from "./data-folder.ts";
import { servePageFiles } from "./page-files.ts";

export interface ServerOptions {
  /** PROTOTYPE. Lets in everybody on this computer, and nobody else. */
  isPrototype?: boolean;
  /** 0 picks a free port. */
  port: number;
  plugins: readonly InstalledPlugin[];
  /** The folder with what must survive a restart, such as which clients are approved. It is made if it does not exist. */
  dataFolder: string;
  /** The folder with the finished web page. Without it, the page comes from somewhere else, such as Vite. */
  pageFolder?: string;
  /** The folder with the finished UI of the plugins, which `ui` of each of them leads to. */
  uiFolder?: string;
  /** Shorter times than in daily use, so that a test does not have to wait for the real ones. */
  times?: Partial<HubTimes & PluginTimes>;
}

/** Everything that F1 consists of on this computer: the Core DB, the hub, the plugins and the page. */
export interface Server {
  /** Where to open the page on this computer. */
  readonly address: string;
  /** Where to open it on other devices in the home. There is one for each network that the computer is on. */
  readonly networkAddresses: readonly string[];
  /** The hub, for something else that serves the page. */
  readonly hubUrl: string;
  /** Finished when all plugin processes have ended and everything is saved. */
  stop(): Promise<void>;
}

export async function startServer({ port, plugins, dataFolder, pageFolder, uiFolder, times, isPrototype = false }: ServerOptions): Promise<Server> {
  const coreDb = openCoreDb(dataFolder);
  const respond = pageFolder || uiFolder ? servePageFiles({ pageFolder, uiFolder }) : undefined;
  const hub = startHub({ coreDb, isOpenToNetwork: !isPrototype, approveAll: isPrototype, port, respond, times });
  const processes = await startPlugins(hub, plugins, times);
  const usedPort = new URL(hub.url).port;
  return {
    address: `http://localhost:${usedPort}`,
    networkAddresses: ownNetworkAddresses().map((address) => `http://${address}:${usedPort}`),
    hubUrl: hub.url,
    async stop() {
      await processes.stop();
      await hub.stop();
      await coreDb.close();
    },
  };
}

function ownNetworkAddresses(): string[] {
  const all = Object.values(networkInterfaces()).flatMap((addresses) => addresses ?? []);
  // Those that begin with 169.254 are made up by a computer that has not been given one, and lead nowhere.
  return all.filter(({ family, internal, address }) => family === "IPv4" && !internal && !address.startsWith("169.254.")).map(({ address }) => address);
}
