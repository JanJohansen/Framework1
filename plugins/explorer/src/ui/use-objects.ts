import { computed, ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { listOf } from "./objects.ts";

/**
 * Every object that exists, whether it is online or not, as rows of the table. The subscription lasts as long as the
 * component that calls this, so the list is followed only while its view is open. `isLoaded` is false until F1 has answered.
 */
export function useObjects() {
  // Both values of `online` find every object, and the query needs no parts, so no values are asked for.
  const objects = useF1().subscribe({ online: [true, false] });
  const isLoaded = ref(false);
  objects.ready.then(() => (isLoaded.value = true));
  return { rows: computed(() => listOf(objects.data)), isLoaded };
}
