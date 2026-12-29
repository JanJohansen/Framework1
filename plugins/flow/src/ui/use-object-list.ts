import { computed, onScopeDispose, ref } from "vue";
import { typeNamesFrom, type Scope } from "@f1/sdk";
import { flowTypes } from "../types/flow-types.ts";
import type { ListedObject } from "./palette.ts";

/** What F1 needs for itself, and what flows are made of. */
const notListed: readonly string[] = ["type@1", "value-type@1", "client@1", "plugin@1", "recording-policy@1", "history@1", "link@1", flowTypes.flow, flowTypes.engine, flowTypes.scriptType];

/** Every object that there is, also those that are offline, and `listed` with those that can be a node in a flow. Call it in `setup`. */
export function useObjectList(f1: Scope) {
  const own = f1.scope();
  onScopeDispose(own.close);
  const all = own.subscribe({ online: [true, false] });
  /** The objects can come one by one at first, and are sorted once they are all there. */
  const isLoaded = ref(false);
  all.ready.then(() => (isLoaded.value = true));
  const listed = computed(() => (Object.values(all.data) as ListedObject[]).filter(({ type }) => !type.some((name) => notListed.includes(name))));
  return { all, listed, isLoaded, typeNames: typeNamesFrom(own) };
}
