import { computed } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { notRecorded, type PolicyAges } from "./history.ts";

/** The recording policies that there are, by the name that a definition and a choice use, such as `on-off` for `policy/on-off`. Call it in `setup`. */
export function usePolicies() {
  const policies = useF1().subscribe({ type: "recording-policy@1" }, ["config"]) as unknown as Subscription<Record<string, LiveObject>>;
  const policyOf = (name: string) => policies.data?.[`policy/${name}`];
  return {
    names: computed(() => Object.keys(policies.data ?? {}).map((id) => id.slice("policy/".length))),
    /** What people call it, also when nothing is recorded. */
    titleOf: (name: string) => (name === notRecorded ? "Not recorded" : (policyOf(name)?.name ?? name)),
    agesOf: (name: string) => policyOf(name)?.config as unknown as PolicyAges | undefined,
  };
}
