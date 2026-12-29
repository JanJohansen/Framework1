import type { InstalledPlugin } from "@f1/core";
import type { App, ChosenPlugin } from "./app.ts";
import type { AppOnPage } from "./app-files.ts";
import type { ServerOptions } from "./server.ts";

export interface CompileOptions {
  /** Where the finished UIs are kept, for the next time. */
  uiFolder: string;
  /** What they are made with. A UI is compiled again when this has changed. Tests use another one. */
  framework?: string;
  /** For the UI of an app, which each app has under the same name. */
  folderName?: string;
}

/** The app as the server needs it. */
type FinishedFiles = Pick<ServerOptions, "pageFolder" | "uiFolder"> & { app: AppOnPage; plugins: readonly InstalledPlugin[] };

/** The name of the folder with the UI of the app, and of the places on the page where its styles count. No plugin can have it. */
export const appUiName = "f1-app";

/** Builds the page, the UI of the app and that of the plugins, as far as something has changed, and gives what the server needs in order to serve them. `uiFolder` is for a test that has plugins of its own. */
export async function finishFiles(app: App, packages: readonly ChosenPlugin[], uiFolder?: string): Promise<FinishedFiles> {
  if (app.hasPage === false) return { app: withoutUi(app), plugins: packages.map(withoutUi) };
  const { buildPageIfNeeded, usualUiFolder } = await import("@f1/main-frame");
  uiFolder ??= usualUiFolder;
  const [pageFolder, plugins, finishedApp] = await Promise.all([buildPageIfNeeded(), compilePlugins(packages, { uiFolder }), compileApp(app, { uiFolder })]);
  return { app: finishedApp, pageFolder, plugins, uiFolder };
}

const withoutUi = <Part extends { uiFile?: string }>({ uiFile, ...rest }: Part) => rest;

/** Compiles the UI of the app itself, if it has one. */
async function compileApp({ uiFile, ...app }: App, options: CompileOptions): Promise<AppOnPage> {
  if (uiFile === undefined) return app;
  const [{ ui, uiProblem }] = (await compilePlugins([{ name: appUiName, title: app.title, uiFile }], { ...options, folderName: `${appUiName}-${app.name}` })) as [InstalledPlugin];
  return { ...app, ui, uiProblem };
}

/** Compiles the UI of each plugin on its own, if needed. One that cannot be compiled gets a text about why instead of an address, and everything else goes on. */
export async function compilePlugins(packages: readonly ChosenPlugin[], { uiFolder, framework, folderName }: CompileOptions): Promise<InstalledPlugin[]> {
  const { compileUiIfNeeded, frameworkFingerprint } = await import("@f1/main-frame");
  const madeWith = framework ?? (await frameworkFingerprint());
  return Promise.all(
    packages.map(async ({ uiFile, sdksFrom, canHaveSeveral: _, ...plugin }) => {
      if (uiFile === undefined) return plugin;
      try {
        return { ...plugin, ui: `/plugins/${await compileUiIfNeeded({ name: plugin.name, uiFile, folderName, sdksFrom }, uiFolder, madeWith)}` };
      } catch (error) {
        const uiProblem = `The UI could not be compiled. ${error instanceof Error ? error.message : error}`;
        console.error(`${plugin.title}: ${uiProblem}`);
        return { ...plugin, uiProblem };
      }
    }),
  );
}
