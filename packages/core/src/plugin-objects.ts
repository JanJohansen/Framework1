import type { Hub } from "./hub.ts";

/** What F1 says about a plugin on its object. */
export interface PluginDescription {
  /** The name it connects with, which its object IDs begin with. */
  name: string;
  /** What people call it. */
  title: string;
  /** The address on the page of its finished UI, a JavaScript module. Missing if it has none. */
  ui?: string;
  /** Why it has a UI that cannot be used, for the user. It is in the output `error` for as long as F1 runs. */
  uiProblem?: string;
}

/** Makes the object of each plugin, such as `plugin/hue`. F1 owns it, so a plugin that is not running is still visible. */
export async function announcePlugins(hub: Hub, plugins: readonly PluginDescription[]): Promise<void> {
  await hub.announce("type/plugin@1", { type: ["type@1"], description: "An installed plugin" });
  for (const { name, title, ui, uiProblem } of plugins) {
    const outputs = ui === undefined ? {} : { ui: { value: ui } };
    await hub.announce(`plugin/${name}`, { type: ["plugin@1"], name: title, persist: true, outputs });
    if (uiProblem !== undefined) await hub.showPluginProblems(name, [uiProblem]);
  }
}
