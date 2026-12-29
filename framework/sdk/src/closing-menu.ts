import { onScopeDispose, type Ref } from "vue";

/** What is used here of a `<details>` and of the page. The SDK also runs outside a browser, so its types do not have those of one. */
interface Menu {
  open: boolean;
  contains(other: unknown): boolean;
  querySelector(selector: "summary"): { focus(): void } | null;
}
interface PageDocument {
  readonly activeElement: unknown;
  addEventListener(name: "pointerdown", listener: (event: { target: unknown }) => void, options: { signal: AbortSignal }): void;
  addEventListener(name: "keydown", listener: (event: { key: string }) => void, options: { signal: AbortSignal }): void;
}

/**
 * Closes a menu that is made of a `<details>` when the user clicks outside it or presses Escape, which a browser does not do by itself.
 * After Escape, the keyboard goes on at what opened the menu. Call it in `setup`, with what `useTemplateRef` returned.
 */
export function useClosingMenu(menu: Readonly<Ref<Menu | null>>): void {
  const page = (globalThis as unknown as { document: PageDocument }).document;
  const ending = new AbortController();
  page.addEventListener("pointerdown", ({ target }) => menu.value && !menu.value.contains(target) && (menu.value.open = false), { signal: ending.signal });
  page.addEventListener(
    "keydown",
    ({ key }) => {
      if (key !== "Escape" || !menu.value?.open) return;
      const hadFocus = menu.value.contains(page.activeElement);
      menu.value.open = false;
      if (hadFocus) menu.value.querySelector("summary")?.focus();
    },
    { signal: ending.signal },
  );
  onScopeDispose(() => ending.abort());
}
