import { watchEffect } from "vue";
import type { Colours } from "@f1/sdk/vue";
import { useRemembered } from "../remembered.ts";

/** What the browser calls each of the choices. */
const schemes: Record<Colours, string> = { dark: "dark", light: "light", device: "light dark" };

/** What the user has chosen for the whole page, also for the screen that waits for approval. Dark is what everyone gets. */
export const colours = useRemembered<Colours>("colours", "dark");

/** Makes the page follow the choice, from now on. Call it once, before anything is shown. */
export function followColours(): void {
  // Something else can have been saved by another version of the page.
  watchEffect(() => (document.documentElement.style.colorScheme = schemes[colours.value] ?? schemes.dark));
}
