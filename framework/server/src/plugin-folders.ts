import { approvedBy, withReason, type App, type ChosenPlugin } from "./app.ts";
import { compilePlugins } from "./finished-files.ts";
import { findPlugins, type PluginInFolder } from "./plugin-descriptions.ts";
import type { ServerPlugins } from "./server.ts";

export interface PluginFoldersOptions {
  /** What the app saves. Those that somebody has added are in `plugins` there, and the finished UI of all that the app has not approved in `plugin-ui`, since F1 cannot always write in its own folder. */
  dataFolder: string;
  /** The folder with the finished UI of those that the app has approved, which is made together with F1. Missing for an app without a page. */
  uiFolder?: string;
  /** Whether the plugin template is used. */
  withTemplate?: boolean;
}

/** The plugins in the folders of an app. */
export interface PluginFolders extends ServerPlugins {
  /** One that was found the last time and can be used, before its UI has been compiled. */
  packageOf(name: string): ChosenPlugin;
}

/** The plugins of an app as `startServer` needs them: found in the folders each time that is asked for, and compiled when they are to be used. */
export function pluginsInFolders(app: App, { dataFolder, uiFolder, withTemplate }: PluginFoldersOptions): PluginFolders {
  let found: readonly PluginInFolder[] = [];
  const { approvedPlugins = [], pluginTemplate, required } = app;
  const usual = new Set(approvedBy(app, { withTemplate: true }));
  const packageOf = (name: string) => withReason(app, found.find((each) => each.name === name && each.plugin !== undefined)!.plugin!);
  return {
    packageOf,
    approved: approvedPlugins,
    ...(withTemplate && pluginTemplate !== undefined && { extra: [pluginTemplate] }),
    required,
    find: () => (found = findPlugins(app, { dataFolder, withTemplate })),
    async install(name) {
      const plugin = packageOf(name);
      if (uiFolder === undefined) {
        const { uiFile: _, sdksFrom: __, canHaveSeveral: ___, ...rest } = plugin;
        return rest;
      }
      const folder = usual.has(name) ? uiFolder : `${dataFolder}/plugin-ui`;
      const [finished] = await compilePlugins([plugin], { uiFolder: folder });
      return { ...finished!, uiFolder: folder };
    },
  };
}
