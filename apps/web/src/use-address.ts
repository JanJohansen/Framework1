import { onScopeDispose, shallowRef, type ShallowRef } from "vue";
import { addressOf, readAddress, type ViewAddress } from "./address.ts";

/** The web address of the page. */
export interface PageAddress {
  /** `undefined` when it does not say what to show. */
  readonly address: Readonly<ShallowRef<ViewAddress | undefined>>;
  /** As when the user follows a link, so the back button returns to where they were. */
  open(plugin: string, path?: string): void;
  /** For what the page decides itself, which the back button must not return to. */
  replace(plugin: string): void;
}

/** Follows the address, also when the user edits it or goes back. Call it in `setup`. */
export function useAddress(): PageAddress {
  const address = shallowRef(readAddress(location.hash));
  const read = () => (address.value = readAddress(location.hash));
  addEventListener("hashchange", read);
  onScopeDispose(() => removeEventListener("hashchange", read));
  return {
    address,
    open: (plugin, path) => void (location.hash = addressOf(plugin, path)),
    replace(plugin) {
      history.replaceState(null, "", addressOf(plugin));
      // The browser does not tell about this one.
      read();
    },
  };
}
