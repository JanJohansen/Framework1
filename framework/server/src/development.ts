import { appFilesOf } from "./app-files.ts";
import { appUiName, finishFiles } from "./finished-files.ts";
import { startServer, type Server, type ServerOptions } from "./server.ts";
import type { App, ChosenPlugin } from "./app.ts";

export interface DevelopmentOptions extends Omit<ServerOptions, "plugins" | "pageFolder" | "uiFolder"> {
  app: App;
  plugins: readonly ChosenPlugin[];
  /** Where Vite keeps what it has prepared, for a test that runs at the same time as `bun run dev`. */
  preparedFolder?: string;
  /** Where the page is served, which is not the port of the hub. Such a test needs 0, for any free port. */
  pagePort?: number;
}

/**
 * Starts all of F1 as `startServer` does, but with the page and the UI of the plugins served by Vite, which shows
 * each edit at once. `address` is that of the page. Only this computer can open it.
 */
export async function startForDevelopment({ app: { uiFile: appUiFile, ...app }, plugins, preparedFolder, pagePort, ...options }: DevelopmentOptions): Promise<Server> {
  if (app.hasPage === false) return startServer({ ...options, ...(await finishFiles(app, plugins)) });
  const { addressWhileEditing, startDevelopmentPage } = await import("@f1/main-frame");
  // Nothing is compiled here, because Vite stops showing edits in a program that it has also built something in.
  const served = plugins.map(({ uiFile, ...plugin }) => ({ ...plugin, ...(uiFile !== undefined && { ui: addressWhileEditing(uiFile) }) }));
  const server = await startServer({ ...options, app, plugins: served });
  const withUi = plugins.flatMap(({ name, uiFile }) => (uiFile === undefined ? [] : [{ name, uiFile }]));
  const ui = appUiFile === undefined ? undefined : addressWhileEditing(appUiFile);
  if (appUiFile !== undefined) withUi.push({ name: appUiName, uiFile: appUiFile });
  const page = await startDevelopmentPage(server.hubUrl, { app: appFilesOf({ ...app, ui }), plugins: withUi, ...(preparedFolder !== undefined && { preparedFolder }), ...(pagePort !== undefined && { pagePort }) });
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
