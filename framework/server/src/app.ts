import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { InstalledPlugin } from "@f1/core";
import type { AppOnPage } from "./app-files.ts";
import { findPlugins, type PluginInFolder, type WhereToLook } from "./plugin-descriptions.ts";
import type { PublishedAt } from "./published-versions.ts";

/** A plugin before its UI has been compiled, so it has no address on the page yet. */
export interface PluginPackage extends Omit<InstalledPlugin, "ui" | "uiProblem" | "neededFor"> {
  /** The path of the entry point of its UI. A plugin has a plugin server, UI, or both. */
  uiFile?: string;
  /** The folder of an app whose SDKs its UI gets, for a plugin that does not have them itself, since it is not a package of this repo. */
  sdksFrom?: string;
  /** Whether it makes sense to have more than one instance of it. */
  canHaveSeveral?: boolean;
}

/**
 * What an app is. The framework knows no app: each has a file that gives this as its default export, made with `defineApp`, and the programs
 * of this package get the path of that file as their first argument, such as `bun framework/server/src/start.ts apps/home/src/app.ts`.
 */
export interface App extends Omit<AppOnPage, "ui" | "uiProblem"> {
  /** The path of the entry point of its own UI, made with `defineAppUi`, for what it has instead of that of F1. It is in a package of its own, `ui` in the folder of the app. */
  uiFile?: string;
  /** `false` for an app that has no page, and either no UI or one that it serves itself. Nothing is then compiled or served, and the UI of plugins is not used. */
  hasPage?: boolean;
  /** The folder of the app, with its `package.json`. A plugin that somebody adds gets the SDKs that are among the dependencies there. */
  folder?: string;
  /** The folders with the plugins that come with the app, each in a folder with `f1-plugin.json`. Those that somebody adds are in `plugins` in the data folder. */
  pluginFolders?: readonly string[];
  /** The names of those that are used from the start, without asking anybody. */
  approvedPlugins?: readonly string[];
  /** Those that cannot be disabled, by their names, and why, such as `{ admin: "to approve new devices" }`. */
  required?: Readonly<Record<string, string>>;
  /** Where the page and the plugins connect, when `F1_PORT` does not say. Without it, 4100. Two apps on the same computer need one each. */
  port?: number;
  /** The folder with everything that is saved, when `F1_DATA_FOLDER` does not say. Without it, `data` in the repo. Two apps never share one. */
  dataFolder?: string;
  /** Where new versions of the app are published. Without it, an app in a container tells nobody about new versions. */
  versions?: PublishedAt;
  /** The name of the plugin that new ones are made from. It is of no use in daily use, and is only there when F1 is started with `--template`. */
  pluginTemplate?: string;
}

/** Changes nothing. It lets the editor check and complete what an app says about itself. */
export function defineApp(app: App): App {
  return app;
}

/** What a program of this package was started with. */
export interface AppArguments {
  /** The path of the file that says what the app is. */
  appFile: string;
  isDevelopment: boolean;
  withTemplate: boolean;
}

/** Reads the arguments of a program, without its own name. */
export function appArguments([appFile, ...options]: readonly string[]): AppArguments {
  if (appFile === undefined || appFile.startsWith("--")) throw new Error("Say first which app to run, such as apps/home/src/app.ts");
  return { appFile: resolve(appFile), isDevelopment: options.includes("--development"), withTemplate: options.includes("--template") };
}

export async function loadApp(appFile: string): Promise<App> {
  const { default: app } = (await import(pathToFileURL(appFile).href)) as { default?: App };
  if (app === undefined) throw new Error(`${appFile} does not say what the app is. Its default export should be made with defineApp`);
  return app;
}

/** A plugin that an app is started with. The app may have decided that it cannot be disabled. */
export type ChosenPlugin = PluginPackage & Pick<InstalledPlugin, "neededFor">;

/** What there is for an app to run, and what of it is used. */
export interface PluginsOfApp {
  readonly found: readonly PluginInFolder[];
  readonly chosen: readonly ChosenPlugin[];
}

/** Finds the plugins of the app, and those that it has approved. One that is approved and cannot be used is among those that were found, with the reason. */
export function choosePlugins(app: App, where: WhereToLook = {}): PluginsOfApp {
  const { approvedPlugins = [], pluginTemplate, required = {} } = app;
  const approved = [...approvedPlugins, ...(where.withTemplate && pluginTemplate !== undefined ? [pluginTemplate] : [])];
  const found = findPlugins(app, where);
  const chosen = approved.flatMap((name): ChosenPlugin[] => {
    const plugin = found.find((each) => each.name === name && each.plugin !== undefined)?.plugin;
    if (plugin === undefined) return [];
    return [required[name] === undefined ? plugin : { ...plugin, neededFor: required[name] }];
  });
  const missing = approved.filter((name) => !found.some((each) => each.name === name));
  return { found: [...found, ...missing.map((name) => ({ name, title: name, folder: "", problem: `${app.title} needs it, but it was not found` }))], chosen };
}

/** The plugins that the app is started with. */
export const pluginsOf = (app: App, { withTemplate = false } = {}): readonly ChosenPlugin[] => choosePlugins(app, { withTemplate }).chosen;
