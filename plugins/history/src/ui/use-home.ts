import { computed, onScopeDispose, ref, shallowRef } from "vue";
import { notRecorded, typeNamesFrom, type LiveObject, type PolicyAges, type RecordedOutput, type Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { objectsOf, type HistoryObject } from "./overview.ts";

/** How long the list waits for more changes before it is made again, since thousands of objects can come one by one when the page opens. */
const refreshWait = 100;

/** All objects with what is recorded of them, and whether this browser may choose. It is followed as long as the view is open. Call it in `setup`. */
export function useHome() {
  const f1 = useF1();
  const listed = f1.subscribe({ online: [true, false] });
  const clients = f1.subscribe({ type: "client@1", online: [true, false] }, ["description"]);
  const recorded = f1.subscribe("f1/history:outputs._recorded.value") as Subscription<RecordedOutput[] | null>;
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  const typeNames = typeNamesFrom(f1);
  const objects = shallowRef<HistoryObject[]>([]);
  const isListed = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    timer ??= setTimeout(() => {
      timer = undefined;
      objects.value = objectsOf({ ...listed.data, ...clients.data }, recorded.data ?? [], typeNames);
    }, refreshWait);
  };
  listed.onChange(refresh);
  clients.onChange(refresh);
  recorded.onChange(refresh);
  typeNames.onChange(refresh);
  listed.ready.then(() => {
    isListed.value = true;
    refresh();
  });
  onScopeDispose(() => clearTimeout(timer));
  return {
    objects,
    /** Until then, an object can look as if it were not recorded. */
    isLoaded: computed(() => isListed.value && Array.isArray(recorded.data)),
    /** F1 decides, but what it would refuse is not offered. */
    canChange: computed(() => me.data?.outputs?.administrator?.value === true && f1.connection === "connected"),
  };
}
export type Home = ReturnType<typeof useHome>;

/** The recording policies, by the name that F1 uses for what is recorded, such as `numbers` for `policy/numbers`. Call it in `setup`. */
export function usePolicies() {
  const policies = useF1().subscribe({ type: "recording-policy@1" }, ["config", "description"]) as unknown as Subscription<Record<string, LiveObject>>;
  const all = computed(() => Object.values(policies.data ?? {}).map(({ id, name, description, config }) => ({ id, name: id.slice("policy/".length), title: name ?? id, description, ages: config as unknown as PolicyAges | undefined })));
  return {
    all,
    /** What people call it, also when nothing is recorded. */
    titleOf: (name: string) => (name === notRecorded ? "Not recorded" : (all.value.find((policy) => policy.name === name)?.title ?? name)),
  };
}
export type Policies = ReturnType<typeof usePolicies>;
