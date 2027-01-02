import { computed, type ComputedRef } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useAccess, useF1 } from "@f1/sdk/vue";
import { clientOfDefinition } from "../types/own-types.ts";

/** Whether the agents of a definition may use their tools of F1, which an administrator decides with the client of the definition. */
export interface ToolsAccess {
  /** `missing` when it has no client, such as before the definition is saved with tools. */
  readonly state: ComputedRef<"missing" | "waiting" | "refused" | "disabled" | "approved">;
  /** What it means, for the page. */
  readonly text: ComputedRef<string>;
  /** Whether this browser may approve it now. */
  readonly canApprove: ComputedRef<boolean>;
  approve(): Promise<void>;
  /** Removes the client, when the definition is removed. Does nothing for somebody who may not. */
  withdraw(): Promise<void>;
}

const texts = {
  missing: "",
  waiting: "The tools cannot be used before an administrator has approved them.",
  refused: "An administrator has refused to let the agents use F1. It can be changed in Admin.",
  disabled: "An administrator has disabled the access to F1. It can be enabled in Admin.",
  approved: "An administrator has approved that the agents use F1.",
};

/** Call it in `setup`, with the ID of a definition that does not change. */
export function useToolsAccess(definition: string): ToolsAccess {
  const f1 = useF1();
  const access = useAccess(f1);
  const id = `client/${clientOfDefinition(definition)}`;
  const client = f1.subscribe(id) as Subscription<LiveObject | undefined>;
  const state = computed(() => {
    const { waiting, refused, disabled } = client.data?.outputs ?? {};
    if (!client.data) return "missing";
    if (refused?.value === true) return "refused";
    if (disabled?.value === true) return "disabled";
    return waiting?.value === false ? "approved" : "waiting";
  });
  const isAdministrator = computed(() => access.allows(client.data, "administer"));
  return {
    state,
    text: computed(() => texts[state.value]),
    canApprove: computed(() => state.value === "waiting" && isAdministrator.value),
    // The role for AI agents, which keeps objects with the tag "protected" out of reach.
    approve: async () => void (await f1.call(`${id}:calls.approve`, { role: "role/agent" })),
    withdraw: async () => void (state.value === "approved" && isAdministrator.value && (await f1.call(`${id}:calls.withdraw`))),
  };
}
