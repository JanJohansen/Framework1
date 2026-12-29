import { computed, ref, watch, type Ref, type WritableComputedRef } from "vue";
import { useRemembered } from "../remembered.ts";

export type Side = "left" | "right";

/** In pixels. */
export const usualSize = { left: 290, right: 340 };

const narrow = matchMedia("(max-width: 700px)");
/** Whether the screen is so narrow that a panel covers the view. The styles of the frame use the same limit. */
export const isNarrow = ref(narrow.matches);
narrow.addEventListener("change", () => (isNarrow.value = narrow.matches));

/** A panel next to the content of a view. It is only shown while the view has something in it, which is not known here. */
export interface Panel {
  readonly isOpen: WritableComputedRef<boolean>;
  /** The width on a wide screen, in pixels. */
  readonly size: Ref<number>;
}

export interface PanelOptions {
  /** The name of the plugin, since the browser remembers the panels for each view. */
  plugin: string;
  side: Side;
  /** What the view itself says about whether the panel is open. While it says nothing, the user decides. */
  given(): boolean | undefined;
  /** Tells the view that the user wants something else. */
  tell(open: boolean): void;
}

/** Call it in `setup` of what is around a view. */
export function usePanel({ plugin, side, given, tell }: PanelOptions): Panel {
  const remembered = useRemembered<boolean>(`panels.${plugin}.${side}-open`, true);
  // A panel that covered the view each time it is opened would be in the way, so this is not remembered.
  const isOpenOnNarrow = ref(false);
  watch(isNarrow, () => (isOpenOnNarrow.value = false));
  const chosen = computed(() => (isNarrow.value ? isOpenOnNarrow : remembered));
  return {
    size: useRemembered<number>(`panels.${plugin}.${side}-size`, usualSize[side]),
    isOpen: computed({
      get: () => given() ?? chosen.value.value,
      set(open) {
        if (given() === undefined) chosen.value.value = open;
        tell(open);
      },
    }),
  };
}

/** On a narrow screen, each panel covers everything, so opening one closes the other. */
export function keepOneOnNarrow(first: Panel, second: Panel): void {
  for (const [opened, other] of [[first, second], [second, first]] as const) {
    watch(opened.isOpen, (open) => {
      if (open && isNarrow.value && other.isOpen.value) other.isOpen.value = false;
    });
  }
}
