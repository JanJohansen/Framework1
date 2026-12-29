import { expect, test } from "bun:test";
import { addressOfServer, isOnlyHere, keyLeftOut, programs } from "../src/ui/connecting.ts";

const address = addressOfServer("192.168.1.5", 4101);
const pasted = (id: string, key?: string) => programs.find((program) => program.id === id)!.textFor(address, key);
const withKey = { Authorization: "Bearer f1_made-up" };

test("each program gets what its own documentation asks for, with the address and the key", () => {
  expect(address).toBe("http://192.168.1.5:4101/mcp");
  const read = (id: string) => JSON.parse(pasted(id, "f1_made-up"));
  expect(read("claude-code")).toEqual({ mcpServers: { f1: { type: "http", url: address, headers: withKey } } });
  expect(read("copilot")).toEqual({ servers: { f1: { type: "http", url: address, headers: withKey } } });
  expect(read("antigravity")).toEqual({ mcpServers: { f1: { serverUrl: address, headers: withKey } } });
  expect(read("lm-studio")).toEqual({ mcpServers: { f1: { url: address, headers: withKey } } });
  expect(read("ollama")).toEqual({ mcpServers: { f1: { type: "http", url: address, headers: withKey } } });
  expect(pasted("unsloth", "f1_made-up").split("\n")).toEqual(["Name: F1", "Type: Remote address", `MCP URL: ${address}`, "Authentication: Access token", "HTTP header: Authorization", "Access token: Bearer f1_made-up"]);
  expect(pasted("other", "f1_made-up")).toContain("Authorization: Bearer f1_made-up");
});

test("without the key, there is a text in its place that nobody takes for a key", () => {
  for (const { id } of programs) {
    expect(pasted(id)).toContain(keyLeftOut);
    expect(pasted(id)).not.toContain("undefined");
  }
});

test("an address that leads to F1 only on its own computer is known", () => {
  expect(["localhost", "127.0.0.1", "192.168.1.5", "f1.home.arpa"].map(isOnlyHere)).toEqual([true, true, false, false]);
});
