import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import type { AgentTool, Mode } from "./entries.ts";
import { mayRead, mayRun, mayWrite, realPlace, type Decision } from "./guard.ts";
import { runCommand } from "./run-command.ts";

/* The four tools for working on a project, which are the same in every harness that lets F1 carry them out. Each says what it wants to do, so that the guard is asked first, and does it only then. */

/** What decides what a tool may do, as it is at the moment. */
export interface Setting {
  readonly folder: string;
  readonly mode: Mode;
  readonly allowed: readonly string[];
}

export interface Wish {
  readonly decision: Decision;
  /** What the person is asked, and everything that is needed to answer. */
  readonly text: string;
  readonly detail: string;
  /** For a command: what "Always allow this" would put on the list. */
  readonly command?: string;
  run(signal: AbortSignal): Promise<{ output: string; failed: boolean }>;
}

const describe = (name: string, description: string, given: Record<string, string>, required: string[]): AgentTool => ({
  name,
  description,
  parameters: { type: "object", properties: Object.fromEntries(Object.entries(given).map(([key, text]) => [key, { type: "string", description: text }])), required },
});
const shell = process.platform === "win32" ? "Windows PowerShell 5.1, where && does not exist" : "sh";
export const projectTools: readonly AgentTool[] = [
  describe("read_file", "Reads a text file, or lists what is in a folder.", { path: "Path in the project, such as src/main.ts, or . for the project itself" }, ["path"]),
  describe("write_file", "Writes a whole text file. An existing file is replaced, so read it first and give all of its new content.", { path: "Path in the project", content: "The complete new content" }, ["path", "content"]),
  describe("find_in_files", "Finds lines with a text in the files of the project. Upper and lower case are the same.", { text: "The exact text, not a pattern", path: "A folder or file to look in. The whole project if left out" }, ["text"]),
  describe("run_command", `Runs a command in ${shell}, in the folder of the project. Run one at a time. It is ended after 2 minutes.`, { command: "The command" }, ["command"]),
];

const done = (output: string) => ({ output, failed: false });
const refuse = (because: string): Wish => ({ decision: { may: "no", because }, text: "", detail: "", run: async () => ({ output: because, failed: true }) });
/** How many characters of a file the model gets, and how many lines a search gives. */
const mostRead = 60_000;
const mostFound = 200;

export function wishOf(name: string, given: Record<string, unknown>, { folder, mode, allowed }: Setting): Wish {
  const text = (key: string) => (typeof given[key] === "string" ? (given[key] as string) : undefined);
  if (name === "run_command") {
    const command = text("command")?.trim();
    if (!command) return refuse("The argument command is missing.");
    return { decision: mayRun(command, allowed, mode), text: "It wants to run a command.", detail: command, command, run: (signal) => runCommand(command, folder, signal) };
  }
  const path = text("path") ?? (name === "find_in_files" ? "." : undefined);
  if (path === undefined) return refuse("The argument path is missing.");
  const real = realPlace(folder, path);
  if ("refused" in real) return refuse(real.refused);
  const { place } = real;
  /** Somebody can have put a link there while the person was thinking. */
  const ifUnchanged = (act: () => string) => async () => {
    const now = realPlace(folder, path);
    return "refused" in now || now.place !== place ? { output: "The path leads somewhere else than when it was asked about.", failed: true } : done(act());
  };
  if (name === "read_file") return { decision: mayRead(folder, place), text: "It wants to read outside its folder.", detail: place, run: ifUnchanged(() => read(place)) };
  if (name === "find_in_files") {
    const wanted = text("text");
    if (!wanted) return refuse("The argument text is missing.");
    return { decision: mayRead(folder, place), text: "It wants to search outside its folder.", detail: `${place}\n${wanted}`, run: ifUnchanged(() => find(place, folder, wanted)) };
  }
  const content = text("content");
  if (content === undefined) return refuse("The argument content is missing.");
  // Outside the folder nothing is read before the person has answered.
  const before = mayRead(folder, place).may === "yes" ? contentOf(place) : undefined;
  return {
    decision: mayWrite(folder, place, mode),
    text: before === undefined ? "It wants to write a file." : "It wants to change a file.",
    detail: `${place}\n\n${difference(before, content)}`,
    run: ifUnchanged(() => {
      mkdirSync(dirname(place), { recursive: true });
      writeFileSync(place, content);
      return `Written: ${relative(folder, place)}`;
    }),
  };
}

function contentOf(place: string): string | undefined {
  try {
    return readFileSync(place, "utf8");
  } catch {
    // It is a new file.
    return undefined;
  }
}

function read(place: string): string {
  if (statSync(place).isDirectory()) return readdirSync(place, { withFileTypes: true }).map((item) => item.name + (item.isDirectory() ? "/" : "")).join("\n") || "The folder is empty.";
  const content = readFileSync(place, "utf8");
  return content.length > mostRead ? `${content.slice(0, mostRead)}\n… the rest was left out` : content;
}

function find(place: string, folder: string, text: string): string {
  const found: string[] = [];
  const wanted = text.toLowerCase();
  const look = (path: string) => {
    if (found.length >= mostFound) return;
    if (statSync(path).isDirectory()) {
      // Links are not followed, since they can lead out of the folder.
      for (const item of readdirSync(path, { withFileTypes: true })) if ((item.isDirectory() || item.isFile()) && !["node_modules", ".git"].includes(item.name)) look(join(path, item.name));
    } else if (statSync(path).size < 1_000_000) {
      readFileSync(path, "utf8").split(/\r?\n/).forEach((line, index) => {
        if (line.toLowerCase().includes(wanted) && found.length < mostFound) found.push(`${relative(folder, path)}:${index + 1}: ${line.slice(0, 300)}`);
      });
    }
  };
  look(place);
  return found.join("\n") || "Nothing was found.";
}

/** What changes, without the lines that are the same at the beginning and at the end. */
export function difference(before: string | undefined, after: string): string {
  const next = after.split(/\r?\n/);
  if (before === undefined) return next.map((line) => `+ ${line}`).join("\n");
  const old = before.split(/\r?\n/);
  let first = 0;
  while (first < Math.min(old.length, next.length) && old[first] === next[first]) first++;
  let last = 0;
  while (last < Math.min(old.length, next.length) - first && old.at(-1 - last) === next.at(-1 - last)) last++;
  return [`From line ${first + 1}:`, ...old.slice(first, old.length - last).map((line) => `- ${line}`), ...next.slice(first, next.length - last).map((line) => `+ ${line}`)].join("\n");
}
