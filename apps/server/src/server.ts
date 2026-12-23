import { startHub, startPlugins, type InstalledPlugin } from "@f1/core";
import { createCoreDb } from "@f1/core-db";
import { servePageFiles } from "./page-files.ts";

export interface ServerOptions {
  /** 0 picks a free port. */
  port: number;
  plugins: readonly InstalledPlugin[];
  /** The folder with the finished web page. Without it, the page comes from somewhere else, such as Vite. */
  pageFolder?: string;
}

/** Everything that F1 consists of on this computer: the Core DB, the hub, the plugins and the page. */
export interface Server {
  /** Where to open the page. */
  readonly address: string;
  /** The hub, for something else that serves the page. */
  readonly hubUrl: string;
  /** Finished when all plugin processes have ended. */
  stop(): Promise<void>;
}

/** Clients are not approved yet, so nobody but this computer may connect. */
const hostname = "127.0.0.1";

export async function startServer({ port, plugins, pageFolder }: ServerOptions): Promise<Server> {
  const hub = startHub({ coreDb: createCoreDb(), hostname, port, respond: pageFolder ? servePageFiles(pageFolder) : undefined });
  const processes = await startPlugins(hub, plugins);
  return {
    address: `http://localhost:${new URL(hub.url).port}`,
    hubUrl: hub.url,
    async stop() {
      await processes.stop();
      await hub.stop();
    },
  };
}
