import { computed, ref } from "vue";
import type { Scope } from "@f1/sdk";
import { flowTypes } from "../types/flow-types.ts";

export interface ListedFlow {
  readonly id: string;
  /** What comes after the name of the plugin in its ID, which is also its web address. */
  readonly slug: string;
  readonly name: string;
  readonly status: "Runs" | "Stopped" | "Not deployed";
  readonly hasDraft: boolean;
  readonly problem?: string;
}

/** All flows, sorted by name. Call it in `setup`. */
export function useFlows(f1: Scope) {
  const flows = f1.subscribe({ type: flowTypes.flow }, ["outputs"]);
  const isLoaded = ref(false);
  flows.ready.then(() => (isLoaded.value = true));
  const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  const list = computed(() =>
    Object.values(flows.data)
      .map(({ id, name = id, outputs }): ListedFlow => {
        const problem = (outputs?.error?.value as string[] | undefined)?.[0];
        const isDeployed = outputs?.deployed?.value !== undefined;
        return {
          id,
          slug: id.slice(id.indexOf("/") + 1),
          name,
          status: !isDeployed ? "Not deployed" : outputs?.running?.value === true ? "Runs" : "Stopped",
          hasDraft: isDeployed && outputs?.draft?.value !== undefined,
          ...(problem !== undefined && { problem }),
        };
      })
      .sort((first, second) => compare(first.name, second.name)),
  );
  return { list, isLoaded };
}
