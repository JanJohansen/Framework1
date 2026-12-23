import type { InstalledPlugin } from "@f1/core";
import type { PluginPackage } from "./installed-plugins.ts";
import type { ServerOptions } from "./server.ts";

export interface CompileOptions {
  /** Where the finished UIs are kept, for the next time. */
  uiFolder: string;
  /** What they are made with. A UI is compiled again when this has changed. Tests use another one. */
  framework?: string;
}

/** Builds the page and the UI of the plugins, as far as something has changed, and gives what the server needs in order to serve them. */
export async function finishFiles(packages: readonly PluginPackage[]): Promise<Pick<ServerOptions, "plugins" | "pageFolder" | "uiFolder">> {
  const { buildPageIfNeeded, usualUiFolder: uiFolder } = await import("@f1/web");
  const [pageFolder, plugins] = await Promise.all([buildPageIfNeeded(), compilePlugins(packages, { uiFolder })]);
  return { pageFolder, plugins, uiFolder };
}

/** Compiles the UI of each plugin on its own, if needed. One that cannot be compiled gets no address, and everything else goes on. */
export async function compilePlugins(packages: readonly PluginPackage[], { uiFolder, framework }: CompileOptions): Promise<InstalledPlugin[]> {
  const { compileUiIfNeeded, frameworkFingerprint } = await import("@f1/web");
  const madeWith = framework ?? (await frameworkFingerprint());
  return Promise.all(
    packages.map(async ({ uiFile, ...plugin }) => {
      if (uiFile === undefined) return plugin;
      try {
        return { ...plugin, ui: `/plugins/${await compileUiIfNeeded({ name: plugin.name, uiFile }, uiFolder, madeWith)}` };
      } catch (error) {
        console.error(`${plugin.title}: The UI could not be compiled. ${error instanceof Error ? error.message : error}`);
        return plugin;
      }
    }),
  );
}
