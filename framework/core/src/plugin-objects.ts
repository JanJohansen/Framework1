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
  /** Such as "to approve new devices". The plugin can then be neither disabled nor removed, and whoever tries is told this. */
  neededFor?: string;
  /** Whether the plugin has a plugin server, which runs in a process of its own. A plugin with only UI has none. */
  hasServer?: boolean;
  /** Whether an administrator can add more instances of it. */
  canHaveSeveral?: boolean;
  /** The plugin that this is another instance of. */
  instanceOf?: { readonly name: string; readonly title: string };
  /** Whether it is used, but its folder is gone. */
  isMissing?: boolean;
  /** Why F1 cannot use it at all, for the user. */
  problem?: string;
}

/** The calls are added to its definition where they are made. */
const pluginType = {
  type: ["type@1"],
  description: "A plugin that is used",
  definition: {
    outputs: {
      disabled: { portType: "state", valueType: "boolean@1", description: "Whether an administrator has stopped the plugin until it is enabled again" },
      missing: { portType: "state", valueType: "boolean@1", description: "Whether the folder of the plugin is gone. It goes on when the folder is back" },
      ui: { portType: "state", valueType: "string@1", description: "Where the page gets the UI of the plugin" },
      version: { portType: "state", valueType: "string@1", description: "The version of the plugin itself. Missing when it does not say" },
      icon: { portType: "state", valueType: "string@1", description: "The icon of the plugin, as an address with the picture in it. Missing when it has none" },
      instanceOf: { portType: "state", valueType: { type: "record@1", fields: { name: "string@1", title: "string@1" } }, description: "The plugin that this is another instance of, whose types and UI it has. Missing for the first one, which has the name of the plugin" },
      server: { portType: "state", valueType: "boolean@1", description: "Whether the plugin has a plugin server, which F1 starts and watches" },
    },
  },
};

export interface PluginObjectsOptions {
  /** Called each time an administrator has disabled or enabled a plugin. */
  onDisabled?: (name: string, isDisabled: boolean) => void;
  /** Called when an administrator removes one. Whoever does it lets `forget` follow. */
  onRemoved?: (name: string, forgetsSaved: boolean) => Promise<void>;
  /** Called when an administrator adds another instance of one that can have several. Fails if it cannot have the name. */
  onInstance?: (plugin: string, name: string, title: string) => Promise<void>;
}

/**
 * The objects of the plugins that are used, such as `plugin/hue`. F1 owns them, so a plugin that is not running is still visible.
 * An administrator can disable a plugin there, and it then stays disabled, also when F1 is started again, or can remove it.
 * Get them with `announcePluginObjects`, which removes those of plugins that are not in `used`. They leave nothing behind but what a user has set, which is there again
 * if the plugin is.
 */
export interface PluginObjects {
  /** Makes the object, or changes it to how the plugin is now. */
  announce(plugin: PluginDescription): Promise<void>;
  /** Removes it, and also what the plugin has saved if that is wanted. The plugin must have stopped. */
  forget(name: string, options: { forgetsSaved: boolean; keepsTypes: boolean }): Promise<void>;
  /** Always how it is now. */
  isDisabled(name: string): boolean;
}

export async function announcePluginObjects(hub: Hub, used: readonly string[], { onDisabled, onRemoved, onInstance }: PluginObjectsOptions = {}): Promise<PluginObjects> {
  const announced = new Map<string, PluginDescription>();
  const disabled = new Set<string>();
  /** Those whose object says that something is wrong, as far as F1 knows. */
  const withProblem = new Set<string>();

  /** Fails if the plugin has to stay as it is. */
  function requireOptional(name: string, change: "disabled" | "removed"): void {
    const plugin = announced.get(name);
    if (!plugin) throw new F1Error("conflict", `"${name}" is not used any more`);
    if (plugin.neededFor !== undefined) throw new F1Error("conflict", `"${plugin.title}" cannot be ${change}, because it is needed ${plugin.neededFor}`);
  }

  const calls: OwnCalls = {
    setDisabled: {
      definition: {
        description: "Stops the plugin and removes its UI from every page, until it is enabled again",
        arguments: { value: { valueType: "boolean@1" } },
      },
      async carryOut(name, { value }, change) {
        if (value || !announced.has(name)) requireOptional(name, "disabled");
        if (disabled.has(name) === value) return;
        await change({ outputs: { disabled: { value } } });
        if (value) disabled.add(name);
        else disabled.delete(name);
        onDisabled?.(name, value as boolean);
      },
    },
    remove: {
      definition: {
        description: "Stops the plugin and does not use it any more. It can be added again",
        arguments: { forgetsSaved: { valueType: "boolean@1", optional: true, description: "Whether what it has saved is deleted too, with its configuration and its history. Otherwise it is there again when the plugin is" } },
      },
      async carryOut(name, { forgetsSaved = false }) {
        requireOptional(name, "removed");
        await onRemoved?.(name, forgetsSaved as boolean);
      },
    },
    addInstance: {
      definition: {
        description: "Runs the plugin once more, as another program with objects and configuration of its own",
        arguments: {
          name: { valueType: "string@1", description: "What its IDs begin with, such as hue-2. It is never changed" },
          title: { valueType: "string@1", description: "What people call it, such as Hue in the garage" },
        },
      },
      async carryOut(plugin, { name, title }) {
        const { title: pluginTitle = plugin, canHaveSeveral } = announced.get(plugin) ?? {};
        if (!canHaveSeveral) throw new F1Error("conflict", `There can be only one "${pluginTitle}"`);
        const givenTitle = (title as string).trim();
        if (givenTitle === "") throw new F1Error("invalid", "It must have a title");
        await onInstance?.(plugin, name as string, givenTitle);
      },
    },
  };

  for (const id of Object.keys((await hub.get(queryId({ type: "plugin@1" }))) as object)) {
    const name = id.slice("plugin/".length);
    if (!used.includes(name)) await hub.forgetPlugin(name);
  }
  hub.answerCalls("plugin", calls);
  await hub.announce("type/plugin@1", { ...pluginType, definition: { ...pluginType.definition, calls: definitionOf(calls) } });

  return {
    async announce(plugin) {
      const { name, title, description, version, icon, ui, uiProblem, neededFor, hasServer, canHaveSeveral = false, instanceOf, isMissing = false, problem = uiProblem } = plugin;
      const id = `plugin/${name}`;
      const isNeeded = neededFor !== undefined;
      announced.set(name, plugin);
      if (!isNeeded && (await hub.get(`${id}:outputs.disabled.value`)) === true) disabled.add(name);
      const outputs = {
        disabled: { value: disabled.has(name) },
        missing: { value: isMissing },
        server: { value: hasServer === true },
        ...(instanceOf !== undefined && { instanceOf: { value: instanceOf } }),
        ...(ui !== undefined && { ui: { value: ui } }),
        ...(version !== undefined && { version: { value: version } }),
        ...(icon !== undefined && { icon: { value: icon } }),
        ...(problem !== undefined && { error: { value: [problem] } }),
      };
      const { setDisabled, remove, addInstance } = calls as Record<string, OwnCalls[string]>;
      // Without the others, a page can see that there is nothing to choose.
      const possible = callsOn({ ...(!isNeeded && { setDisabled: setDisabled!, remove: remove! }), ...(canHaveSeveral && { addInstance: addInstance! }) });
      await hub.announce(id, { type: ["plugin@1"], name: title, ...(description !== undefined && { description }), persist: true, outputs, calls: possible });
      if (problem === undefined && !withProblem.delete(name)) return;
      if (problem !== undefined) withProblem.add(name);
      await hub.showPluginProblems(name, problem === undefined ? [] : [problem]);
    },
    async forget(name, options) {
      for (const each of [announced, disabled, withProblem]) each.delete(name);
      await hub.forgetPlugin(name, options);
    },
    isDisabled: (name) => disabled.has(name),
  };
}
