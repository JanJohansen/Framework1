import { F1Error, queryId } from "@f1/protocol";
import type { Hub } from "./hub.ts";
import { callsOn, definitionOf, type OwnCalls } from "./own-calls.ts";

/** What F1 says about a plugin on its object. */
export interface PluginDescription {
  /** The name it connects with, which its object IDs begin with. */
  name: string;
  /** What people call it. */
  title: string;
  /** What it does, in a sentence. */
  description?: string;
  /** Its own version, such as `1.2.0`. */
  version?: string;
  /** Its icon, as an address with the picture in it. */
  icon?: string;
  /** The address on the page of its finished UI, a JavaScript module. Missing if it has none. */
  ui?: string;
  /** Why it has a UI that cannot be used, for the user. It is in the output `error` for as long as F1 runs. */
  uiProblem?: string;
  /** Such as "to approve new devices". The plugin can then not be disabled, and whoever tries is told this. */
  neededFor?: string;
  /** Whether the plugin has a plugin server, which runs in a process of its own. A plugin with only UI has none. */
  hasServer?: boolean;
}

/** The calls are added to its definition where they are made. */
const pluginType = {
  type: ["type@1"],
  description: "An installed plugin",
  definition: {
    outputs: {
      disabled: { portType: "state", valueType: "boolean@1", description: "Whether an administrator has stopped the plugin until it is enabled again" },
      ui: { portType: "state", valueType: "string@1", description: "Where the page gets the UI of the plugin" },
      version: { portType: "state", valueType: "string@1", description: "The version of the plugin itself. Missing when it does not say" },
      icon: { portType: "state", valueType: "string@1", description: "The icon of the plugin, as an address with the picture in it. Missing when it has none" },
      server: { portType: "state", valueType: "boolean@1", description: "Whether the plugin has a plugin server, which F1 starts and watches" },
    },
  },
};

/**
 * Makes the object of each plugin, such as `plugin/hue`. F1 owns it, so a plugin that is not running is still visible.
 * An administrator can disable the plugin there, and it then stays disabled, also when F1 is started again.
 * `onDisabled` is called each time that changes.
 *
 * A plugin that was installed when F1 last ran and is not any more leaves nothing behind but what a user has set, which is there again
 * if the plugin is.
 *
 * Returns the names of those that are disabled, and always knows how it is now.
 */
export async function announcePlugins(hub: Hub, plugins: readonly PluginDescription[], onDisabled?: (name: string, isDisabled: boolean) => void): Promise<ReadonlySet<string>> {
  const installed = new Map(plugins.map((plugin) => [plugin.name, plugin]));
  const disabled = new Set<string>();

  const calls: OwnCalls = {
    setDisabled: {
      definition: {
        description: "Stops the plugin and removes its UI from every page, until it is enabled again",
        arguments: { value: { valueType: "boolean@1" } },
      },
      async carryOut(name, { value }, change) {
        const plugin = installed.get(name);
        if (!plugin) throw new F1Error("conflict", `"${name}" is not installed any more`);
        const { title, neededFor } = plugin;
        if (value && neededFor !== undefined) throw new F1Error("conflict", `"${title}" cannot be disabled, because it is needed ${neededFor}`);
        if (disabled.has(name) === value) return;
        await change({ outputs: { disabled: { value } } });
        if (value) disabled.add(name);
        else disabled.delete(name);
        onDisabled?.(name, value as boolean);
      },
    },
  };

  for (const id of Object.keys((await hub.get(queryId({ type: "plugin@1" }))) as object)) {
    const name = id.slice("plugin/".length);
    if (!installed.has(name)) await hub.forgetPlugin(name);
  }

  hub.answerCalls("plugin", calls);
  await hub.announce("type/plugin@1", { ...pluginType, definition: { ...pluginType.definition, calls: definitionOf(calls) } });
  for (const { name, title, description, version, icon, ui, uiProblem, neededFor, hasServer } of plugins) {
    const id = `plugin/${name}`;
    const isNeeded = neededFor !== undefined;
    if (!isNeeded && (await hub.get(`${id}:outputs.disabled.value`)) === true) disabled.add(name);
    const outputs = { disabled: { value: disabled.has(name) }, server: { value: hasServer === true }, ...(ui !== undefined && { ui: { value: ui } }), ...(version !== undefined && { version: { value: version } }), ...(icon !== undefined && { icon: { value: icon } }) };
    // Without the call, a page can see that there is nothing to choose.
    await hub.announce(id, { type: ["plugin@1"], name: title, ...(description !== undefined && { description }), persist: true, outputs, calls: isNeeded ? {} : callsOn(calls) });
    if (uiProblem !== undefined) await hub.showPluginProblems(name, [uiProblem]);
  }
  return disabled;
}
