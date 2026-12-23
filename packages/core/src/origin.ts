/** The names of this computer, which nobody else can make a web address lead to. */
const thisComputer = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Whether a WebSocket may be opened. A browser lets any website open one to this computer, but says in
 * `Origin` where the page came from. Only the page that F1 itself serves is let in. The name must be one
 * of this computer's own, since the owner of a website can make its name lead anywhere. A program that is
 * not a browser sends no `Origin`.
 */
export function isFromOwnPage(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (origin === null) return true;
  if (!URL.canParse(origin)) return false;
  const { host, hostname } = new URL(origin);
  return host === headers.get("host") && thisComputer.includes(hostname);
}
