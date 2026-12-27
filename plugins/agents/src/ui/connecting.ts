/** Where an agent connects, seen from this browser. The name or IP address is the one that the page was opened by. */
export function addressOfServer(hostname: string, port: number): string {
  return `http://${hostname}:${port}/mcp`;
}

/** The line that connects Claude Code. */
export function lineForClaudeCode(address: string, key: string): string {
  return `claude mcp add --transport http f1 ${address} --header "Authorization: Bearer ${key}"`;
}

/** Whether the address leads to F1 only on the computer where F1 runs. */
export function isOnlyHere(hostname: string): boolean {
  return hostname === "localhost" || hostname === "[::1]" || hostname.startsWith("127.");
}
