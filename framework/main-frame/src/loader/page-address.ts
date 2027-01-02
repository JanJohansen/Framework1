import { shallowRef, type ShallowRef } from "vue";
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

/** What the address needs of the browser. The hash is the part from `#`. */
export interface BrowserAddress {
  readonly hash: string;
  open(hash: string): void;
  replace(hash: string): void;
}

/** Keeps the address of the page. Call `read` when the browser tells that it has changed. `useAddress` does both in a page. */
export function createPageAddress(browser: BrowserAddress): PageAddress & { read(): void } {
  let known = browser.hash;
  const address = shallowRef(readAddress(known));
  const read = () => {
    known = browser.hash;
    address.value = readAddress(known);
  };
  return {
    address,
    read,
    open(plugin, path) {
      browser.open(addressOf(plugin, path));
      // The browser tells about it a little later, and a view could until then change the address that it has just left.
      read();
    },
    replace(plugin, path) {
      // The user has just gone somewhere else, and the browser has not told about it yet. What is shown now has no say in that.
      if (browser.hash !== known) return read();
      browser.replace(addressOf(plugin, path));
      // The browser does not tell about this one.
      read();
    },
  };
}
