import type { Hub } from "./hub.ts";

/** What F1 says about a plugin on its object. */
export interface PluginDescription {
  /** The name it connects with, which its object IDs begin with. */
  name: string;
  /** What people call it. */
  title: string;
  /** The address on the page of its finished UI, a JavaScript module. Missing if it has none. */
  ui?: string;
}

/** Makes the object of each plugin, such as `plugin/hue`. F1 owns it, so a plugin that is not running is still visible. */
export async function announcePlugins(hub: Hub, plugins: readonly PluginDescription[]): Promise<void> {
  await hub.announce("type/plugin@1", { type: ["type@1"], description: "An installed plugin" });
  for (const { name, title, ui } of plugins) {
    const outputs = ui === undefined ? {} : { ui: { value: ui } };
    await hub.announce(`plugin/${name}`, { type: ["plugin@1"], name: title, persist: true, outputs });
  }
}
