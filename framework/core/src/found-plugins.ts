import type { Hub } from "./hub.ts";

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

/** Tells on the object `f1/plugins` which plugins there are besides those that run. */
export async function announceFoundPlugins(hub: Hub, found: readonly FoundPlugin[], used: ReadonlySet<string>): Promise<void> {
  const available = found.filter(({ name, problem }) => problem !== undefined || !used.has(name)).map(({ name, title, description, version, icon, folder, problem }) => ({ name, title, description, version, icon, folder, problem }));
  await hub.announce("type/plugins@1", foundType);
  await hub.announce(foundId, { type: ["plugins@1"], name: "Plugins", outputs: { available: { value: available } } });
}
