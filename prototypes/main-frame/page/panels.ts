// PROTOTYPE. The size of the panels, remembered for each plugin while the page is open.
import { computed, reactive, ref } from "vue";

interface Panel { size: number; open: boolean }
const remembered = reactive<Record<string, { left: Panel; right: Panel }>>({});
const narrow = matchMedia("(max-width: 700px)");
export const isNarrow = ref(narrow.matches);
narrow.addEventListener("change", () => (isNarrow.value = narrow.matches));

/** A view may decide itself whether a panel is open, with v-model:left-open or v-model:right-open. */
export function usePanels(props: any, emit: any) {
  // Read it back, since ??= would give the object itself and not the reactive one.
  remembered[props.plugin] ??= { left: { size: 230, open: !isNarrow.value }, right: { size: 300, open: true } };
  const panels = remembered[props.plugin]!;
  const openOf = (side: "left" | "right") =>
    computed({
      get: () => props[`${side}Open`] ?? panels[side].open,
      set: (open: boolean) => { panels[side].open = open; emit(`update:${side}Open`, open); },
    });
  return { panels, leftOpen: openOf("left"), rightOpen: openOf("right"), isNarrow };
}
export const viewProps = { plugin: { type: String, required: true }, title: String, path: String, /** The content goes to the edges, for a view that wants all the space. */ edgeToEdge: Boolean, leftTitle: String, rightTitle: String, leftOpen: { type: Boolean, default: undefined }, rightOpen: { type: Boolean, default: undefined } } as const;
export const viewEvents = ["update:leftOpen", "update:rightOpen"];
