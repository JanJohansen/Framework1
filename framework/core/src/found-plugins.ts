import { F1Error } from "@f1/protocol";
import type { Hub } from "./hub.ts";
import { callsOn, definitionOf, type OwnCalls } from "./own-calls.ts";

const foundId = "f1/plugins";

/** A plugin that F1 has found by its description, which is all that is known about it. None of its code has run for this. */
export interface FoundPlugin {
  readonly name: string;
  /** What people call it. */
  readonly title: string;
  readonly description?: string;
  /** Its own version, such as `1.2.0`. */
  readonly version?: string;
  /** Its icon, as an address with the picture in it. */
  readonly icon?: string;
  /** Where it is. Two folders can have a plugin with the same name, and only one of them is used. */
  readonly folder: string;
  /** Why it cannot be used, for a person. */
  readonly problem?: string;
}

const foundType = {
  type: ["type@1"],
  description: "The plugins that Framework1 has found",
  definition: {
    outputs: {
      available: {
        portType: "state",
        valueType: {
          type: "list@1",
          items: { type: "record@1", fields: { name: "string@1", title: "string@1", description: "string@1", version: "string@1", icon: "string@1", folder: "string@1", problem: "string@1" } },
        },
        description: "Those that are not used. None of their code has run. One with a problem cannot be used, and all but the name, the title and the folder can be missing",
      },
    },
  },
};

/** What has happened in the folders since F1 last looked, with the titles of the plugins. */
export interface LookedAgain {
  readonly found: readonly string[];
  /** Those with another description, such as a new version. */
  readonly changed: readonly string[];
  /** Those whose folder is not there any more. */
  readonly gone: readonly string[];
}

/** Compares what was found before with what is found now. */
export function differenceBetween(before: readonly FoundPlugin[], now: readonly FoundPlugin[]): LookedAgain {
  const titles = (plugins: readonly FoundPlugin[]) => plugins.map(({ title }) => title);
  // Those that a test gives as they are have no folder.
  const keyOf = ({ folder, name }: FoundPlugin) => `${folder} ${name}`;
  const [earlier, later] = [before, now].map((plugins) => new Map(plugins.map((plugin) => [keyOf(plugin), plugin]))) as [Map<string, FoundPlugin>, Map<string, FoundPlugin>];
  return {
    found: titles(now.filter((plugin) => !earlier.has(keyOf(plugin)))),
    changed: titles(now.filter((plugin) => earlier.has(keyOf(plugin)) && !Bun.deepEquals(earlier.get(keyOf(plugin)), plugin))),
    gone: titles(before.filter((plugin) => !later.has(keyOf(plugin)))),
  };
}

const titleList = { type: "list@1", items: "string@1" };

/** What an administrator can ask of the found plugins. Both fail with a text for the user, and what comes of them is seen in the objects. */
export interface FoundPluginsOptions {
  /** Looks for plugins again. */
  onFind(): Promise<LookedAgain>;
  /** Begins to use one that is available. */
  onAdd(name: string): Promise<void>;
}

/** Makes the object `f1/plugins`, which tells which plugins there are besides those that are used. The function that it returns tells how it is now. */
export async function announceFoundPlugins(hub: Hub, { onFind, onAdd }: FoundPluginsOptions): Promise<(available: readonly FoundPlugin[]) => Promise<void>> {
  let known: readonly FoundPlugin[] = [];
  const calls: OwnCalls = {
    find: {
      definition: { description: "Looks in the folders again. A plugin that is new there can then be added, and one whose folder has gone or is back is noticed", result: { type: "record@1", fields: { found: titleList, changed: titleList, gone: titleList } } },
      carryOut: async () => ({ result: await onFind() }),
    },
    add: {
      definition: {
        description: "Begins to use a plugin that is available, whose code can then do whatever Framework1 can do on the computer",
        arguments: { name: { valueType: "string@1", description: "Its name in `available`" } },
      },
      async carryOut(_, { name }) {
        const plugin = known.find((each) => each.name === name && each.problem === undefined) ?? known.find((each) => each.name === name);
        if (!plugin) throw new F1Error("not-found", `There is no plugin called "${name}" that can be added`);
        if (plugin.problem !== undefined) throw new F1Error("conflict", `"${plugin.title}" cannot be used. ${plugin.problem}`);
        await onAdd(plugin.name);
      },
    },
  };
  hub.answerCalls(foundId, calls);
  await hub.announce("type/plugins@1", { ...foundType, definition: { ...foundType.definition, calls: definitionOf(calls) } });
  return async (available) => {
    known = available;
    const shown = available.map(({ name, title, description, version, icon, folder, problem }) => ({ name, title, description, version, icon, folder, problem }));
    await hub.announce(foundId, { type: ["plugins@1"], name: "Plugins", outputs: { available: { value: shown } }, calls: callsOn(calls) });
  };
}
