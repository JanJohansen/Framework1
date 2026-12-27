import { expect, test } from "bun:test";
import { addressOfServer, isOnlyHere, lineForClaudeCode } from "../src/ui/connecting.ts";

test("the line for Claude Code has the address that the page was opened by, and the key", () => {
  const line = lineForClaudeCode(addressOfServer("192.168.1.5", 4101), "f1_made-up");
  expect(line).toBe('claude mcp add --transport http f1 http://192.168.1.5:4101/mcp --header "Authorization: Bearer f1_made-up"');
});

test("an address that leads to F1 only on its own computer is known", () => {
  expect(["localhost", "127.0.0.1", "192.168.1.5", "f1.home.arpa"].map(isOnlyHere)).toEqual([true, true, false, false]);
});
