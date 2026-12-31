import { ref, shallowRef, onScopeDispose } from "vue";
import { systemObjectsFrom, typeNamesFrom } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { listOf, type ObjectRow } from "./objects.ts";
import { throttle } from "./throttle.ts";

/** How long the list waits for more objects to arrive before it is made again. */
const refreshWait = 100;

/**
 * Every object that exists, whether it is online or not, as rows of the list. The subscription lasts as long as the
 * component that calls this, so the list is followed only while its view is open. `isLoaded` is false until F1 has answered.
 */
export function useObjects() {
  // Both values of `online` find every object, and the query needs no parts, so no values are asked for.
  const f1 = useF1();
  const objects = f1.subscribe({ online: [true, false] });
  const typeNames = typeNamesFrom(f1);
  const isSystem = systemObjectsFrom(f1);
  const isLoaded = ref(false);
  objects.ready.then(() => (isLoaded.value = true));
  const rows = shallowRef<ObjectRow[]>(listOf(objects.data, typeNames, isSystem));
  // Thousands of objects can arrive one by one when the page opens. The list is sorted once for each batch of them, not for each.
  const refresh = throttle(() => (rows.value = listOf(objects.data, typeNames, isSystem)), refreshWait);
  objects.onChange(refresh.request);
  typeNames.onChange(refresh.request);
  onScopeDispose(refresh.cancel);
  return { rows, isLoaded };
}
