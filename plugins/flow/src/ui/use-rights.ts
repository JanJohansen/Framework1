import { computed, onScopeDispose, ref } from "vue";
import type { LiveObject, Scope, Subscription } from "@f1/sdk";

/** What the user of this page may do with flows. Only an administrator can change them, and only where there is room for it. Call it in `setup`. */
export function useRights(f1: Scope) {
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  // The same width as that at which the panels of the page cover the view.
  const narrow = matchMedia("(max-width: 700px)");
  const isNarrow = ref(narrow.matches);
  const changed = () => (isNarrow.value = narrow.matches);
  narrow.addEventListener("change", changed);
  onScopeDispose(() => narrow.removeEventListener("change", changed));

  const isAdministrator = computed(() => me.data?.outputs.administrator?.value === true);
  return { isNarrow, isAdministrator, mayEdit: computed(() => isAdministrator.value && !isNarrow.value), ready: me.ready };
}
