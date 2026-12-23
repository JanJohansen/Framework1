import type { InstalledPlugin } from "@f1/core";

/** The only place that knows which plugins there are. */
export const installedPlugins: readonly InstalledPlugin[] = [
  { name: "home-assistant", title: "Home Assistant", serverFile: Bun.fileURLToPath(import.meta.resolve("@f1/home-assistant/plugin-server")) },
];
