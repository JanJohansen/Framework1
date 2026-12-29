import { BlockList, isIP } from "node:net";
import { hostname as computerName } from "node:os";

/** The addresses that are only used inside a home, and those of the computer itself. */
const homeAddresses = new BlockList();
for (const [network, length] of [["127.0.0.0", 8], ["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16], ["169.254.0.0", 16]] as const) homeAddresses.addSubnet(network, length, "ipv4");
homeAddresses.addAddress("::1", "ipv6");
for (const [network, length] of [["fc00::", 7], ["fe80::", 10]] as const) homeAddresses.addSubnet(network, length, "ipv6");

/** What a proxy adds. Behind one, the address of the sender is that of the proxy, and says nothing about where the request came from. */
const proxyHeaders = ["forwarded", "via", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-forwarded-port", "x-forwarded-server", "x-real-ip", "cf-connecting-ip"];

/** An IPv4 address has something in front of it on a connection that can be of both sorts. */
export const plainAddress = (address: string) => address.replace(/^::ffff:(?=\d+\.)/i, "");

export function isHomeAddress(address: string): boolean {
  const plain = plainAddress(address);
  const version = isIP(plain);
  return version !== 0 && homeAddresses.check(plain, version === 4 ? "ipv4" : "ipv6");
}

/**
 * Why a request is refused before anything in it is read, or `undefined` if it may go on. The owner wants the MCP server open to the home network and
 * closed to the internet. `names` are those that F1 may be opened by, besides an IP address and the name of the computer.
 *
 * The names are checked because the owner of a website can make any other name lead to F1.
 */
export function whyRefused(headers: Headers, sender: string, names: readonly string[]): string | undefined {
  if (!isHomeAddress(sender)) return "Only the home network can connect";
  if (proxyHeaders.some((name) => headers.has(name))) return "A connection through a proxy is refused, since it hides where it comes from";
  // Only browsers send it, and no page is served here.
  if (headers.has("origin")) return "A web page cannot connect";
  const host = `http://${headers.get("host") ?? ""}`;
  if (!URL.canParse(host) || !isOwnName(new URL(host).hostname, names)) return "Use the IP address of Framework1, or a name that is in F1_NAMES";
  return undefined;
}

function isOwnName(hostname: string, names: readonly string[]): boolean {
  const computer = computerName().toLowerCase();
  return isIP(hostname.replace(/^\[|\]$/g, "")) !== 0 || ["localhost", computer, `${computer}.local`, ...names.map((name) => name.toLowerCase())].includes(hostname);
}
