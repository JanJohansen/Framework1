import { provideEditing, useF1 } from "@f1/sdk/vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { ref, watch, type Ref } from "vue";

export interface Reloading {
  /** F1 has another version than the page, and somebody is editing, so the user decides when the page is loaded again. */
  readonly needsReload: Readonly<Ref<boolean>>;
  reload(): void;
}

/**
 * Loads the page again when F1 has been restarted with another version, so that a tablet on a wall gets it without anybody touching it. The address
 * leads to the same view. Nothing is loaded while somebody is editing. Call it in `setup` of the page.
 */
export function useReloading(): Reloading {
  const update = useF1().subscribe("f1/update") as Subscription<LiveObject | undefined>;
  const told = new Set<() => boolean>();
  provideEditing((isEditing) => {
    told.add(isEditing);
    return () => told.delete(isEditing);
  });
  const needsReload = ref(false);
  const reload = () => location.reload();

  /** The version that this page came with. */
  let own: string | undefined;
  watch(
    () => update.data?.outputs?.version?.value as string | undefined,
    (version) => {
      // There is none while F1 is away, and never during development.
      if (version === undefined) return;
      own ??= version;
      if (version === own) needsReload.value = false;
      else if (isInTheMiddle() || [...told].some((isEditing) => isEditing())) needsReload.value = true;
      else reload();
    },
    { immediate: true },
  );
  return { needsReload, reload };
}

/** What anybody can see is being used, whichever plugin it belongs to: a field that text is written in, or a dialog. */
function isInTheMiddle(): boolean {
  if (document.querySelector("dialog[open]")) return true;
  const field = document.activeElement;
  if (field instanceof HTMLInputElement) return !["button", "checkbox", "color", "file", "radio", "range", "reset", "submit"].includes(field.type) && !field.readOnly;
  return field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement || (field instanceof HTMLElement && field.isContentEditable);
}
