import { appFilesOf } from "./app-files.ts";
import { appUiName } from "./finished-files.ts";
import { pluginsInFolders } from "./plugin-folders.ts";
import { startServer, type Server, type ServerOptions } from "./server.ts";
import type { App, ChosenPlugin } from "./app.ts";
import type { DevelopmentPage, UiSource } from "@f1/main-frame";

export interface DevelopmentOptions extends Omit<ServerOptions, "app" | "plugins" | "pageFolder" | "uiFolder"> {
  app: App;
  /** Other plugins than those in the folders of the app, for a test. */
  plugins?: readonly ChosenPlugin[];
  /** Whether the plugin template is used too. */
  withTemplate?: boolean;
  /** Where Vite keeps what it has prepared, for a test that runs at the same time as `bun run dev`. */
  preparedFolder?: string;
  /** Where the page is served, which is not the port of the hub. Such a test needs 0, for any free port. */
  pagePort?: number;
}

/**
 * Starts all of F1 as `startServer` does, but with the page and the UI of the plugins served by Vite, which shows
 * each edit at once. `address` is that of the page. Only this computer can open it.
 */
export async function startForDevelopment({ app: { uiFile: appUiFile, ...app }, plugins, withTemplate, preparedFolder, pagePort, ...options }: DevelopmentOptions): Promise<Server> {
  const { addressWhileEditing, startDevelopmentPage } = await import("@f1/main-frame");
  const uis: UiSource[] = appUiFile === undefined ? [] : [{ name: appUiName, uiFile: appUiFile }];
  let page: DevelopmentPage | undefined;

  /** Nothing is compiled here, because Vite stops showing edits in a program that it has also built something in. */
  async function served({ uiFile, sdksFrom, ...plugin }: ChosenPlugin) {
    if (uiFile === undefined) return plugin;
    const ui = { name: plugin.name, uiFile, sdksFrom };
    if (page) await page.addUi(ui);
    else uis.push(ui);
    return { ...plugin, ui: addressWhileEditing(uiFile) };
  }

  const inFolders = pluginsInFolders(app, { dataFolder: options.dataFolder, withTemplate });
  const found = plugins === undefined ? { ...inFolders, install: async (name: string) => served(inFolders.packageOf(name)) } : await Promise.all(plugins.map(served));
  const server = await startServer({ ...options, renamedPlugins: app.renamedPlugins, access: app.access, app, plugins: found });
  const ui = appUiFile === undefined ? undefined : addressWhileEditing(appUiFile);
  page = await startDevelopmentPage(server.hubUrl, { app: appFilesOf({ ...app, ui }), plugins: uis, ...(preparedFolder !== undefined && { preparedFolder }), ...(pagePort !== undefined && { pagePort }) });
  const { address, stop } = page;
  return {
    address,
    networkAddresses: [],
    hubUrl: server.hubUrl,
    async stop() {
      await stop();
      await server.stop();
    },
  };
}
