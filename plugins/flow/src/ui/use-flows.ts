import { computed, ref } from "vue";
import type { Scope } from "@f1/sdk";
import { flowTypes } from "../types/flow-types.ts";

export interface ListedFlow {
  readonly id: string;
  readonly name: string;
  readonly status: "Runs" | "Stopped" | "Disabled" | "Not deployed";
  readonly isDisabled: boolean;
  readonly hasDraft: boolean;
  readonly problem?: string;
}

export type Flows = ReturnType<typeof useFlows>;

/** All flows, by their IDs. Call it in `setup`. */
export function useFlows(f1: Scope) {
  const flows = f1.subscribe({ type: flowTypes.flow }, ["outputs"]);
  const isLoaded = ref(false);
  flows.ready.then(() => (isLoaded.value = true));
  const byId = computed(
    () =>
      new Map(
        Object.values(flows.data).map(({ id, name = id, outputs }): [string, ListedFlow] => {
          const problem = (outputs?.error?.value as string[] | undefined)?.[0];
          const isDeployed = outputs?.deployed?.value !== undefined;
          const isDisabled = outputs?.disabled?.value === true;
          const status = isDisabled ? "Disabled" : !isDeployed ? "Not deployed" : outputs?.running?.value === true ? "Runs" : "Stopped";
          return [id, { id, name, status, isDisabled, hasDraft: isDeployed && outputs?.draft?.value !== undefined, ...(problem !== undefined && { problem }) }];
        }),
      ),
  );
  return { byId, isLoaded };
}
