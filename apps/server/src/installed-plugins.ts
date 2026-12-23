import type { InstalledPlugin } from "@f1/core";

/** A plugin as it is in this repo: its UI has not been compiled yet, so it has no address on the page. */
export interface PluginPackage extends Omit<InstalledPlugin, "ui" | "uiProblem"> {
  /** The path of the entry point of its UI. A plugin has a plugin server, UI, or both. */
  uiFile?: string;
}

/** The only place that knows which plugins there are. */
export const installedPlugins: readonly PluginPackage[] = [
  { name: "home-assistant", title: "Home Assistant", serverFile: pathOf("@f1/home-assistant/plugin-server") },
  { name: "explorer", title: "Explorer", uiFile: pathOf("@f1/explorer/ui") },
  { name: "lamps", title: "Lamps", uiFile: pathOf("@f1/lamps/ui") },
  { name: "admin", title: "Admin", uiFile: pathOf("@f1/admin/ui"), neededFor: "to approve new devices" },
];

function pathOf(entryPoint: string): string {
  return Bun.fileURLToPath(import.meta.resolve(entryPoint));
}
