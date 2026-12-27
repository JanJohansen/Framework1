import { computed, shallowReactive } from "vue";
import type { Layout } from "../types/layout.ts";

interface Draft {
  readonly layout: Layout;
  /** What was saved when the editing began. */
  readonly basis: string;
}

/** What is being edited, by the ID of the dashboard. It is kept while the page is, so that one can look something up elsewhere in F1 and go on. */
const drafts = shallowReactive(new Map<string, Draft>());

/** Whether any dashboard is being edited, also one that is not shown now. */
export const isAnyEdited = () => drafts.size > 0;

/** The changes to the dashboard that is open, which nobody else sees before they are saved. `board` is its ID, and `saved` what everybody sees. */
export function useDraft(board: () => string | undefined, saved: () => Layout | undefined) {
  const draft = computed(() => drafts.get(board() ?? ""));
  return {
    layout: computed(() => draft.value?.layout),
    isChanged: computed(() => draft.value !== undefined && JSON.stringify(draft.value.layout) !== draft.value.basis),
    /** Somebody else has saved the dashboard since the editing began. */
    isOvertaken: computed(() => draft.value !== undefined && saved() !== undefined && JSON.stringify(saved()) !== draft.value.basis),
    begin: () => drafts.set(board()!, { layout: saved()!, basis: JSON.stringify(saved()) }),
    change: (layout: Layout) => drafts.set(board()!, { basis: draft.value!.basis, layout }),
    end: (id = board()!) => drafts.delete(id),
  };
}
