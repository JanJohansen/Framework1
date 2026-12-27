import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Finds out where a connection comes from. `proxy` is the name or the IP address of a proxy that the user has put in front of F1, such as `caddy`.
 * What it says in `X-Forwarded-For` is believed, and from anybody else it is not, since a client could make up its own.
 */
export function createSenderFinder(proxy?: string): (headers: Headers, address: string) => Promise<string> {
  /** Looked up each time, since a container can get another address when it is started again. */
  async function isProxy(address: string): Promise<boolean> {
    const found = await lookup(proxy!, { all: true }).catch(() => []);
    return found.some((each) => each.address === address);
  }

  return async (headers, sender) => {
    // An address of the older sort can be written as one of the newer.
    const address = sender.replace(/^::ffff:(?=\d+\.)/i, "");
    // The proxy adds the last one. Those before it are what it was told.
    const forwarded = headers.get("x-forwarded-for")?.split(",").at(-1)!.trim() ?? "";
    return proxy !== undefined && isIP(forwarded) !== 0 && (await isProxy(address)) ? forwarded : address;
  };
}
