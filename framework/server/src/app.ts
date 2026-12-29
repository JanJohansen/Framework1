import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { InstalledPlugin } from "@f1/core";

/** A plugin before its UI has been compiled, so it has no address on the page yet. */
export interface PluginPackage extends Omit<InstalledPlugin, "ui" | "uiProblem"> {
  /** The path of the entry point of its UI. A plugin has a plugin server, UI, or both. */
  uiFile?: string;
}

/**
 * What an app is. The framework knows no app: each has a file that gives this as its default export, made with `defineApp`, and the programs
 * of this package get the path of that file as their first argument, such as `bun framework/server/src/start.ts apps/home/src/app.ts`.
 */
export interface App {
  /** Those that are always there. */
  plugins: readonly PluginPackage[];
  /** What a new plugin is made from. It is of no use in daily use, and is only there when F1 is started with `--template`. */
  pluginTemplate?: PluginPackage;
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

/** The plugins that the app is started with. */
export function pluginsOf({ plugins, pluginTemplate }: App, { withTemplate }: Pick<AppArguments, "withTemplate">): readonly PluginPackage[] {
  return withTemplate && pluginTemplate !== undefined ? [...plugins, pluginTemplate] : plugins;
}
