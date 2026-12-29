import { isIP } from "node:net";
import { hostname as computerName } from "node:os";

/**
 * Whether a WebSocket may be opened. A browser lets any website open one to F1, but says in `Origin`
 * where the page came from. Only the page that F1 itself serves is let in, so the page must have come
 * from the same address that the WebSocket is opened to. `names` are those that the user has chosen for F1. A program that is not a browser sends no `Origin`.
 */
export function isFromOwnPage(headers: Headers, names: readonly string[] = []): boolean {
  const origin = headers.get("origin");
  if (origin === null) return true;
  if (!URL.canParse(origin)) return false;
  const { host, hostname } = new URL(origin);
  return host === headers.get("host") && isOwnName(hostname, names);
}

/**
 * The owner of a website can make its name lead to F1, and the two addresses are then the same. That
 * cannot be done with a number, nor with a name that only exists on the home network. Any other name must be chosen by the user.
 */
function isOwnName(hostname: string, names: readonly string[]): boolean {
  const computer = computerName().toLowerCase();
  return isIP(hostname.replace(/^\[|\]$/g, "")) !== 0 || ["localhost", computer, `${computer}.local`, ...names.map((name) => name.toLowerCase())].includes(hostname);
}
