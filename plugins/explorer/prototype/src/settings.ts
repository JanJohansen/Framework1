/** What the bar at the bottom has chosen. */
import { reactive } from "vue";

export const settings = reactive({ cards: "types" as "types" | "sides", colours: "dark" as "dark" | "light" });
