import { computed, ref, type ComputedRef, type Ref } from "vue";
import type { LiveObject, Scope, Subscription } from "@f1/sdk";

/** Whether this browser is an administrator, which can change while the page is open. `isKnown` is when F1 has answered. Call it in `setup`, with what `useF1` returned. */
export function useAdministrator(f1: Scope): { readonly isAdministrator: ComputedRef<boolean>; readonly isKnown: Ref<boolean>; readonly ready: Promise<unknown> } {
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  const isKnown = ref(false);
  const known = () => void (isKnown.value = true);
  me.ready.then(known, known);
  return { isAdministrator: computed(() => me.data?.outputs?.administrator?.value === true), isKnown, ready: me.ready };
}
