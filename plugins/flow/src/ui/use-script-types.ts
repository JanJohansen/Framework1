import { computed, ref, watch } from "vue";
import type { Scope } from "@f1/sdk";
import { categoryOrder } from "../types/block-types.ts";
import type { BlockNode } from "../types/flow-graph.ts";
import { engineId, flowTypes } from "../types/flow-types.ts";
import { blockTypeOfVersion, contentFrom, findBlockTypeIn, latestOf, nameOfVersion, slugOf, type ScriptType, type ScriptVersion } from "../types/script-types.ts";
import { usesOf, type TypeUse } from "../types/type-uses.ts";
import type { Flows } from "./use-flows.ts";

export type ScriptTypes = ReturnType<typeof useScriptTypes>;

/** All script types, with where they are used and what can be done to them. Call it in `setup`. `flows` has the flow graphs in which they are. */
export function useScriptTypes(f1: Scope, flows: Flows) {
  const objects = f1.subscribe({ type: flowTypes.scriptType }, ["outputs"]);
  const bySlug = computed(
    () =>
      new Map(
        Object.values(objects.data).flatMap(({ id, name = id, description = "", outputs }): [string, ScriptType][] => {
          const versions = outputs?.versions?.value as readonly ScriptVersion[] | undefined;
          return versions?.length ? [[slugOf(id), { id, name, description, category: (outputs?.category?.value as string | undefined) ?? "Script", notes: (outputs?.notes?.value as string | undefined) ?? "", versions }]] : [];
        }),
      ),
  );
  const find = computed(() => findBlockTypeIn(bySlug.value));
  /** The slug of the type whose window is open. */
  const shown = ref<string>();
  // A type that comes later with the same slug does not open a window by itself.
  watch(bySlug, (now) => shown.value !== undefined && !now.has(shown.value) && (shown.value = undefined));
  const callOn = (slug: string, call: string, given: Record<string, unknown> = {}) => f1.call(`${bySlug.value.get(slug)!.id}:calls.${call}`, given);

  /** Finished when this browser has got the version, so that a node can be drawn with it. */
  function untilKnown(name: string): Promise<string> {
    return new Promise((resolve) => {
      const stop = watch(
        find,
        (now) => {
          if (!now(name)) return;
          queueMicrotask(() => stop());
          resolve(name);
        },
        { immediate: true },
      );
    });
  }

  return {
    ready: objects.ready,
    bySlug,
    /** Finds every type of block, also those that come with F1. */
    find: (name: string) => find.value(name),
    /** The latest version of each, as something that can be put in a flow. */
    blocks: computed(() => [...bySlug.value.values()].map((type) => blockTypeOfVersion(type, latestOf(type)))),
    /** The categories that there are, and those that F1 suggests. */
    categories: computed(() => [...new Set([...categoryOrder, ...[...bySlug.value.values()].map(({ category }) => category)])]),
    shown,
    usesOf: (slug: string): TypeUse[] => {
      const type = bySlug.value.get(slug);
      return type ? usesOf(type, [...flows.byId.value.values()], find.value) : [];
    },

    /** Makes a type from a node, and returns the name of its first version. New nodes begin with the default values of this one. */
    async create(node: BlockNode, name: string, category: string): Promise<string> {
      const id = (await f1.call(`${engineId}:calls.createScriptType`, { name, category, version: contentFrom(node, find.value, true) })) as string;
      return untilKnown(nameOfVersion(slugOf(id), 1));
    },
    /** Makes the next version from a node that has been changed, and returns its name. `basedOn` is the version that the node was made from. */
    async addVersion(slug: string, node: BlockNode, basedOn: number, { evenIfNewer, takesValues }: { evenIfNewer: boolean; takesValues: boolean }): Promise<string> {
      const number = (await callOn(slug, "addVersion", { version: contentFrom(node, find.value, takesValues), basedOn, evenIfNewer })) as number;
      return untilKnown(nameOfVersion(slug, number));
    },
    /** Gives nodes the latest version. Returns the flows that could not be changed, with the reasons. */
    updateNodes: (slug: string, nodes: readonly { flow: string; node: string }[]) => callOn(slug, "updateNodes", { nodes }) as Promise<{ flow: string; problem: string }[]>,
    change: (slug: string, changes: { name?: string; description?: string; notes?: string; category?: string }) => callOn(slug, "change", changes),
    remove: (slug: string) => callOn(slug, "remove"),
  };
}
