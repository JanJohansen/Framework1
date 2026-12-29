import type { InstalledPlugin } from "@f1/core";

/** A plugin as it is in this repo: its UI has not been compiled yet, so it has no address on the page. */
export interface PluginPackage extends Omit<InstalledPlugin, "ui" | "uiProblem"> {
  /** The path of the entry point of its UI. A plugin has a plugin server, UI, or both. */
  uiFile?: string;
}

/** Those that are always there. This file is the only place that knows which plugins there are. */
export const installedPlugins: readonly PluginPackage[] = [
  { name: "home-assistant", title: "Home Assistant", serverFile: pathOf("@f1/home-assistant/plugin-server") },
  { name: "teamspeak", title: "TeamSpeak", serverFile: pathOf("@f1/teamspeak/plugin-server") },
  { name: "admin", title: "Admin", uiFile: pathOf("@f1/admin/ui"), neededFor: "to approve new devices" },
  { name: "dashboard", title: "Dashboards", serverFile: pathOf("@f1/dashboard/plugin-server"), uiFile: pathOf("@f1/dashboard/ui") },
  { name: "flow", title: "Flows", serverFile: pathOf("@f1/flow/plugin-server"), uiFile: pathOf("@f1/flow/ui") },
  { name: "history", title: "History", serverFile: pathOf("@f1/history/plugin-server"), uiFile: pathOf("@f1/history/ui") },
  { name: "notifications", title: "Notifications", uiFile: pathOf("@f1/notifications/ui") },
  { name: "agents", title: "Agents", serverFile: pathOf("@f1/agents/plugin-server"), uiFile: pathOf("@f1/agents/ui") },
  { name: "explorer", title: "Explorer", uiFile: pathOf("@f1/explorer/ui") },
];

/** What a new plugin is made from. It has made-up objects that show what a plugin can do, which are of no use in daily use. */
export const pluginTemplate: PluginPackage = { name: "plugin-template", title: "Plugin template", serverFile: pathOf("@f1/plugin-template/plugin-server"), uiFile: pathOf("@f1/plugin-template/ui") };

/** The plugins that F1 is started with. `--template` among the arguments of the command adds the plugin template. */
export function pluginsFor(commandArguments: readonly string[]): readonly PluginPackage[] {
  return commandArguments.includes("--template") ? [...installedPlugins, pluginTemplate] : installedPlugins;
}

function pathOf(entryPoint: string): string {
  return Bun.fileURLToPath(import.meta.resolve(entryPoint));
}
