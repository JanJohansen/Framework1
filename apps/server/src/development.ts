import { startServer, type Server, type ServerOptions } from "./server.ts";
import type { PluginPackage } from "./installed-plugins.ts";

export interface DevelopmentOptions extends Omit<ServerOptions, "plugins" | "pageFolder" | "uiFolder"> {
  plugins: readonly PluginPackage[];
  /** Where Vite keeps what it has prepared, for a test that runs at the same time as `bun run dev`. */
  preparedFolder?: string;
}

/**
 * Starts all of F1 as `startServer` does, but with the page and the UI of the plugins served by Vite, which shows
 * each edit at once. `address` is that of the page. Only this computer can open it.
 */
export async function startForDevelopment({ plugins, preparedFolder, ...options }: DevelopmentOptions): Promise<Server> {
  const { addressWhileEditing, startDevelopmentPage } = await import("@f1/web");
  // Nothing is compiled here, because Vite stops showing edits in a program that it has also built something in.
  const served = plugins.map(({ uiFile, ...plugin }) => ({ ...plugin, ...(uiFile !== undefined && { ui: addressWhileEditing(uiFile) }) }));
  const server = await startServer({ ...options, plugins: served });
  const page = await startDevelopmentPage(server.hubUrl, preparedFolder);
  return {
    address: page.address,
    networkAddresses: [],
    hubUrl: server.hubUrl,
    async stop() {
      await page.stop();
      await server.stop();
    },
  };
}
