import { computed, ref } from "vue";
import { compareNames, type Scope } from "@f1/sdk";
import type { FlowGraph } from "../types/flow-graph.ts";
import { flowTypes } from "../types/flow-types.ts";

export interface ListedFlow {
  readonly id: string;
  readonly name: string;
  readonly status: "Runs" | "Stopped" | "Disabled" | "Not deployed";
  readonly isDisabled: boolean;
  readonly hasDraft: boolean;
  /** It goes up each time the draft is changed. */
  readonly draftVersion: number;
  readonly problem?: string;
  /** What runs, and what is being edited, where there is one. */
  readonly deployed?: FlowGraph;
  readonly draft?: FlowGraph;
}

/** What needs the user first, and what does nothing on purpose last. */
const inOrder: readonly ListedFlow["status"][] = ["Stopped", "Runs", "Not deployed", "Disabled"];
/** The flows for the overview: those that have stopped first, and those with the same status by name. */
export const overviewOf = (flows: Iterable<ListedFlow>) => [...flows].sort((first, second) => inOrder.indexOf(first.status) - inOrder.indexOf(second.status) || compareNames(first.name, second.name));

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
          const [deployed, draft] = [outputs?.deployed?.value as FlowGraph | undefined, outputs?.draft?.value as FlowGraph | undefined];
          const isDeployed = deployed !== undefined;
          const isDisabled = outputs?.disabled?.value === true;
          const status = isDisabled ? "Disabled" : !isDeployed ? "Not deployed" : outputs?.running?.value === true ? "Runs" : "Stopped";
          return [id, { id, name, status, isDisabled, hasDraft: isDeployed && draft !== undefined, draftVersion: (outputs?.draftVersion?.value as number | undefined) ?? 0, ...(problem !== undefined && { problem }), ...(deployed && { deployed }), ...(draft && { draft }) }];
        }),
      ),
  );
  return { byId, isLoaded };
}
