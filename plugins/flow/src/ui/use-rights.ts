import { computed, onScopeDispose, ref } from "vue";
import type { Scope } from "@f1/sdk";
import { useAccessTo } from "@f1/sdk/vue";

/** What the user of this page may do with flows. Changing them needs the access level Change, and is possible only where there is room for it. Call it in `setup`. */
export function useRights(f1: Scope) {
  const engine = useAccessTo(f1, "flow/engine");
  // The same width as that at which the panels of the page cover the view.
  const narrow = matchMedia("(max-width: 700px)");
  const isNarrow = ref(narrow.matches);
  const changed = () => (isNarrow.value = narrow.matches);
  narrow.addEventListener("change", changed);
  onScopeDispose(() => narrow.removeEventListener("change", changed));

  const mayChange = computed(() => engine.allows("change"));
  return { isNarrow, mayChange, mayEdit: computed(() => mayChange.value && !isNarrow.value), ready: engine.ready };
}
