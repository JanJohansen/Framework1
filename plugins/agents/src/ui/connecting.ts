/** How programs are connected to F1: the address, and what is pasted into each of them. */

/** Where an agent connects, seen from this browser. The name or IP address is the one that the page was opened by. */
export function addressOfServer(hostname: string, port: number): string {
  return `http://${hostname}:${port}/mcp`;
}

/** Whether the address leads to F1 only on the computer where F1 runs. */
export function isOnlyHere(hostname: string): boolean {
  return hostname === "localhost" || hostname === "[::1]" || hostname.startsWith("127.");
}

/** Is in the examples when the key is not known, since F1 shows a key only once. */
export const keyLeftOut = "THE KEY OF THE AGENT";

/** An example for one program where an MCP server can be configured. Each follows the documentation of the program, which it links to. */
export interface ProgramExample {
  readonly id: string;
  readonly name: string;
  /** What the user does, in order. The text is pasted in one of the steps. */
  readonly steps: readonly string[];
  readonly textFor: (address: string, key?: string) => string;
  /** What is good to know about the program. */
  readonly note?: string;
  readonly documentation?: string;
}

const headersWith = (key = keyLeftOut) => ({ Authorization: `Bearer ${key}` });
/** The programs agree on nearly everything, except for the name of the list and of the address. */
const configured = (list: string, describe: (address: string) => object) => (address: string, key?: string) => JSON.stringify({ [list]: { f1: { ...describe(address), headers: headersWith(key) } } }, undefined, 2);
const withType = (url: string) => ({ type: "http", url });

const mergeNote = (list: string) => `If the file is not empty, put only what is between the outermost braces in it. If it already has "${list}", put only the part that begins with "f1" in there.`;

export const programs: readonly ProgramExample[] = [
  {
    id: "claude-code",
    name: "Claude Code, also in VS Code",
    steps: [
      "Open the file .claude.json in your user folder, such as C:\\Users\\you\\.claude.json. F1 is then there in every project. For a single project, make a file named .mcp.json in its folder instead.",
      "Paste this in the file, and save it.",
      "Start a new conversation. The command /mcp shows whether F1 is connected.",
    ],
    textFor: configured("mcpServers", withType),
    note: `${mergeNote("mcpServers")} The key is then in the file, so do not share a .mcp.json with others.`,
    documentation: "https://code.claude.com/docs/en/mcp",
  },
  {
    id: "copilot",
    name: "GitHub Copilot in VS Code",
    steps: ["Press Ctrl+Shift+P in VS Code, and choose MCP: Open User Configuration.", "Paste this in the file, and save it.", "Choose the agent mode in the chat. The tools of F1 are in its list of tools."],
    textFor: configured("servers", withType),
    note: mergeNote("servers"),
    documentation: "https://code.visualstudio.com/docs/agents/reference/mcp-configuration",
  },
  {
    id: "antigravity",
    name: "Antigravity",
    steps: ["Click … at the top of the agent panel, and then MCP Servers, Manage MCP Servers and View raw config.", "Paste this in the file, and save it."],
    textFor: configured("mcpServers", (serverUrl) => ({ serverUrl })),
    note: mergeNote("mcpServers"),
    documentation: "https://antigravity.google/docs/mcp",
  },
  {
    id: "lm-studio",
    name: "LM Studio",
    steps: ["Open the tab Program in the right sidebar, and click Install and then Edit mcp.json.", "Paste this in the file, and save it.", "Choose a model that can use tools."],
    textFor: configured("mcpServers", (url) => ({ url })),
    note: mergeNote("mcpServers"),
    documentation: "https://lmstudio.ai/docs/app/mcp",
  },
  {
    id: "unsloth",
    name: "Unsloth",
    steps: [
      "Click MCP in the toolbar of the chat, and then Add custom MCP.",
      "Fill in these fields. Leave Use OAuth sign-in off, and click Add header under Custom headers to get the last two.",
      "Click Test connection, and then Add server.",
      "Turn on both F1 in the list and Use MCP Servers. Choose a model that can use tools.",
    ],
    textFor: (address, key) => `Display name: F1\nURL: ${address}\nHeader name: Authorization\nHeader value: Bearer ${key ?? keyLeftOut}`,
    note: "The documentation of Unsloth has no example with an address on another computer. If the test fails there, look at whether that computer can be reached.",
    documentation: "https://unsloth.ai/docs/basics/mcp",
  },
  {
    id: "ollama",
    name: "Ollama",
    steps: [
      "Install ollmcp, a program that others have made, with pip install --upgrade ollmcp. It needs Python.",
      "Save this as a file, such as f1.json.",
      "Start it with ollmcp -j f1.json, and choose a model that can use tools.",
    ],
    textFor: configured("mcpServers", withType),
    note: "Ollama runs the model, and its documentation has nothing about MCP servers, so another program has to connect the two. A model from Ollama can also be used in GitHub Copilot in VS Code, which is then connected as described there.",
    documentation: "https://github.com/jonigl/mcp-client-for-ollama",
  },
  {
    id: "other",
    name: "Another program",
    steps: ["Add an MCP server of the type HTTP, which is also called Streamable HTTP, with this address and header."],
    textFor: (address, key) => `Address: ${address}\nHeader: Authorization: Bearer ${key ?? keyLeftOut}`,
    note: "Some programs have a field for a key or token instead of the header. It takes the key alone.",
  },
];
