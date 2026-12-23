import { computed, ref } from "vue";
import { light } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { lampParts } from "./lamp.ts";

/** All lamps, whichever plugin they come from. `isLoaded` is false until it is known which there are. Call it in `setup`. */
export function useLamps() {
  const lamps = useF1().subscribe({ type: light }, lampParts);
  const isLoaded = ref(false);
  lamps.ready.then(() => (isLoaded.value = true));
  return { byId: computed(() => lamps.data), all: computed(() => Object.values(lamps.data)), isLoaded };
}
