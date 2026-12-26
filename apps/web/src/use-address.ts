import { onScopeDispose, shallowRef, type ShallowRef } from "vue";
import { addressOf, readAddress, type ViewAddress } from "./address.ts";

/** The web address of the page. */
export interface PageAddress {
  /** `undefined` when it does not say what to show. */
  readonly address: Readonly<ShallowRef<ViewAddress | undefined>>;
  /** As when the user follows a link, so the back button returns to where they were. */
  open(plugin: string, path?: string): void;
  /** Without a step for the back button: what the page decides itself, and what a view says about how it is seen. */
  replace(plugin: string, path?: string): void;
}

/** Follows the address, also when the user edits it or goes back. Call it in `setup`. */
export function useAddress(): PageAddress {
  const address = shallowRef(readAddress(location.hash));
  const read = () => (address.value = readAddress(location.hash));
  addEventListener("hashchange", read);
  onScopeDispose(() => removeEventListener("hashchange", read));
  return {
    address,
    open(plugin, path) {
      location.hash = addressOf(plugin, path);
      // The browser tells about it a little later, and a view could until then change the address that it has just left.
      read();
    },
    replace(plugin, path) {
      history.replaceState(null, "", addressOf(plugin, path));
      // The browser does not tell about this one.
      read();
    },
  };
}
