import type { FoundPlugin } from "./found-plugins.ts";
import type { PluginDescription } from "./plugin-objects.ts";

/** A plugin that is ready to be used. */
export interface InstalledPlugin extends Omit<PluginDescription, "neededFor" | "problem" | "canHaveSeveral"> {
  /** The path of its plugin server. Without one, the plugin has no process. */
  serverFile?: string;
  /** Such as "to approve new devices". The plugin can then be neither disabled nor removed, and whoever tries is told this. */
  neededFor?: string;
  /** Whether it makes sense to have more than one instance of it. */
  canHaveSeveral?: boolean;
}

/** What F1 itself and the page use. */
const reserved = ["f1", "f1-app", "plugin", "client", "type", "value-type", "policy"];

/** Why nothing that F1 starts can have this name, for a person, or `undefined` if it can. IDs and types begin with it. */
export function problemWithPluginName(name: string): string | undefined {
  if (!/^[a-z][a-z0-9-]*$/.test(name)) return "It must be small letters, digits and -, and begin with a letter";
  return reserved.includes(name) ? `"${name}" is used by Framework1 itself` : undefined;
}

/** Where the plugins come from, which is the folders of an app. Core knows only this, and neither folders nor how a UI is compiled. */
export interface PluginSource {
  /** The names of those that are used without asking anybody, in the order that they are started in. From then on, they are remembered like those that an administrator adds. */
  readonly approved: readonly string[];
  /** Those that are used only for as long as they are named here, such as the plugin template. */
  readonly extra?: readonly string[];
  /** Why some can be neither disabled nor removed, by their names. */
  readonly required?: Readonly<Record<string, string>>;
  /** Looks for plugins, each time as if it was the first. None of their code runs. Of two with the same name, only the first can be without a problem. */
  find(): readonly FoundPlugin[];
  /** Makes one that was found the last time ready, such as compiling its UI. What goes wrong with that is in `uiProblem`. */
  install(name: string): Promise<InstalledPlugin>;
}

/** Plugins that are given as they are, for a test. */
export function fixedPlugins(plugins: readonly InstalledPlugin[]): PluginSource {
  return {
    approved: [],
    extra: plugins.map(({ name }) => name),
    required: Object.fromEntries(plugins.flatMap(({ name, neededFor }) => (neededFor === undefined ? [] : [[name, neededFor]]))),
    find: () => plugins.map(({ name, title }) => ({ name, title, folder: "" })),
    install: async (name) => plugins.find((plugin) => plugin.name === name)!,
  };
}
