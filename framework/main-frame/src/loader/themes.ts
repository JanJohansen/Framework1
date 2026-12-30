import { watchPostEffect } from "vue";
import type { ThemeChoice } from "@f1/sdk/vue";
import { useRemembered } from "../remembered.ts";

/** What the user can choose between. The server has put the list in the head of the page, with a program that chooses one before anything is shown. */
export const themes: readonly ThemeChoice[] = (globalThis as { f1Themes?: ThemeChoice[] }).f1Themes ?? [{ key: "night", title: "Night" }];

/** The key of what the user has chosen for the whole page, also for the screen that waits for approval. */
export const theme = useRemembered<string>("theme", themes[0]!.key);
// Such as one that another version of the app had.
if (!themes.some(({ key }) => key === theme.value)) theme.value = themes[0]!.key;

/** Makes the page follow the choice, from now on. Call it once, before anything is shown. */
export function followTheme(): void {
  watchPostEffect(() => {
    document.documentElement.dataset.theme = theme.value;
    // Where the browser itself has colours, such as around an installed page.
    const frame = getComputedStyle(document.documentElement).getPropertyValue("--f1-frame").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", frame);
  });
}
