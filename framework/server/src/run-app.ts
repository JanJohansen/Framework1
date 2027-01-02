import type { App } from "./app.ts";
import { startForDevelopment, type DevelopmentOptions } from "./development.ts";
import { finishFiles } from "./finished-files.ts";
import { pluginsInFolders } from "./plugin-folders.ts";
import { startServer, type Server, type ServerOptions } from "./server.ts";

export interface RunOptions extends Omit<ServerOptions, "app" | "plugins" | "pageFolder" | "uiFolder">, Pick<DevelopmentOptions, "preparedFolder" | "pagePort"> {
  app: App;
  /** Whether the plugin template is used too. */
  withTemplate?: boolean;
  /** Serves the page with Vite, which updates it while it is edited. */
  isDevelopment?: boolean;
}

/** Starts an app as in daily use, with the plugins in its folders: those that it has approved, and those that administrators have added. Builds first what has changed. */
export async function runApp({ app, withTemplate, isDevelopment = false, preparedFolder, pagePort, ...options }: RunOptions): Promise<Server> {
  if (isDevelopment && app.hasPage !== false) return startForDevelopment({ ...options, app, withTemplate, preparedFolder, pagePort });
  const { app: finished, pageFolder, uiFolder } = await finishFiles(app, []);
  return startServer({ ...options, renamedPlugins: app.renamedPlugins, access: app.access, app: finished, pageFolder, uiFolder, plugins: pluginsInFolders(app, { dataFolder: options.dataFolder, uiFolder, withTemplate }) });
}
