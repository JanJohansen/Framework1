/** What the bar at the bottom has chosen. */
import { computed, reactive } from "vue";
import { own, reka } from "./kits.ts";

export const settings = reactive({ layout: "rows" as "rows" | "cards", kit: "own" as "own" | "reka", descriptions: "below" as "below" | "hover", colours: "dark" as "dark" | "light" });
export const kit = computed(() => (settings.kit === "own" ? own : reka));
