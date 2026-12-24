import { onScopeDispose, type Ref } from "vue";

/**
 * Closes a menu that is made of a `<details>` when the user clicks outside it or presses Escape, which a browser does not do by itself.
 * After Escape, the keyboard goes on at what opened the menu. Call it in `setup`.
 */
export function useClosingMenu(menu: Readonly<Ref<HTMLDetailsElement | null>>): void {
  const ending = new AbortController();
  document.addEventListener("pointerdown", ({ target }) => menu.value && !menu.value.contains(target as Node) && (menu.value.open = false), { signal: ending.signal });
  document.addEventListener(
    "keydown",
    ({ key }) => {
      if (key !== "Escape" || !menu.value?.open) return;
      const hadFocus = menu.value.contains(document.activeElement);
      menu.value.open = false;
      if (hadFocus) menu.value.querySelector("summary")?.focus();
    },
    { signal: ending.signal },
  );
  onScopeDispose(() => ending.abort());
}
