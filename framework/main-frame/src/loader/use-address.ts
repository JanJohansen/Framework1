import { onScopeDispose } from "vue";
import { createPageAddress, type PageAddress } from "./page-address.ts";

/** Follows the address, also when the user edits it or goes back. Call it in `setup`. */
export function useAddress(): PageAddress {
  const { read, ...address } = createPageAddress({
    get hash() {
      return location.hash;
    },
    open: (hash) => void (location.hash = hash),
    replace: (hash) => history.replaceState(null, "", hash),
  });
  addEventListener("hashchange", read);
  onScopeDispose(() => removeEventListener("hashchange", read));
  return address;
}
