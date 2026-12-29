/** The four tools of the simple harness. Each says what it wants to do, so that the guard is asked first, and then does it. */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { runCommand } from "./commands.ts";
import { mayRead, mayRun, mayWrite, realPlace, type Decision } from "./guard.ts";
import type { Mode } from "./src/types.ts";

export interface Setting { folder: string; mode: Mode; allowed: readonly string[] }
export interface Wish {
  decision: Decision;
  /** What the person is asked, and everything that is needed to answer. */
  text: string;
  detail: string;
  command?: string;
  run(signal: AbortSignal): Promise<{ output: string; failed: boolean }>;
}

const describe = (name: string, description: string, properties: Record<string, string>, required: string[]) => ({ type: "function", function: { name, description, parameters: { type: "object", properties: Object.fromEntries(Object.entries(properties).map(([key, text]) => [key, { type: "string", description: text }])), required } } });
export const toolDescriptions = [
  describe("read_file", "Reads a text file, or lists what is in a folder.", { path: "Path in the project, such as src/main.ts, or . for the project itself" }, ["path"]),
  describe("write_file", "Writes a whole text file. An existing file is replaced, so read it first and give all of its new content.", { path: "Path in the project", content: "The complete new content" }, ["path", "content"]),
  describe("find_in_files", "Finds lines with a text in the files of the project. Upper and lower case are the same.", { text: "The exact text, not a pattern", path: "A folder or file to look in. The whole project if left out" }, ["text"]),
  describe("run_command", "Runs a command in Windows PowerShell 5.1, in the folder of the project. && does not exist there. It is ended after 2 minutes.", { command: "The command" }, ["command"]),
];

const done = (output: string) => ({ output, failed: false });
const refuse = (because: string): Wish => ({ decision: { may: "no", because }, text: "", detail: "", run: async () => ({ output: because, failed: true }) });

/** What changes, without the lines that are the same at the beginning and at the end. */
function difference(before: string | undefined, after: string): string {
  const next = after.split(/\r?\n/);
  if (before === undefined) return next.map((line) => `+ ${line}`).join("\n");
  const old = before.split(/\r?\n/);
  let first = 0;
  while (first < Math.min(old.length, next.length) && old[first] === next[first]) first++;
  let last = 0;
  while (last < Math.min(old.length, next.length) - first && old.at(-1 - last) === next.at(-1 - last)) last++;
  return [`From line ${first + 1}:`, ...old.slice(first, old.length - last).map((line) => `- ${line}`), ...next.slice(first, next.length - last).map((line) => `+ ${line}`)].join("\n");
}

function find(place: string, folder: string, text: string): string {
  const found: string[] = [];
  const look = (path: string) => {
    if (found.length >= 200) return;
    if (statSync(path).isDirectory()) {
      // Links are not followed, since they can lead out of the folder.
      for (const item of readdirSync(path, { withFileTypes: true })) if ((item.isDirectory() || item.isFile()) && !["node_modules", ".git"].includes(item.name)) look(join(path, item.name));
    } else if (statSync(path).size < 1_000_000) {
      readFileSync(path, "utf8").split(/\r?\n/).forEach((line, index) => {
        if (line.toLowerCase().includes(text.toLowerCase()) && found.length < 200) found.push(`${relative(folder, path)}:${index + 1}: ${line.slice(0, 300)}`);
      });
    }
  };
  look(place);
  return found.join("\n") || "Nothing was found.";
}

export function wishOf(name: string, given: Record<string, unknown>, { folder, mode, allowed }: Setting): Wish {
  const text = (key: string) => (typeof given[key] === "string" ? (given[key] as string) : undefined);
  if (name === "run_command") {
    const command = text("command");
    if (!command?.trim()) return refuse("The argument command is missing.");
    return { decision: mayRun(command, allowed, mode), text: "It wants to run a command.", detail: command, command, run: (signal) => runCommand(command, folder, signal) };
  }
  if (!["read_file", "write_file", "find_in_files"].includes(name)) return refuse(`There is no tool ${name}.`);
  const path = text("path") ?? (name === "find_in_files" ? "." : undefined);
  if (path === undefined) return refuse("The argument path is missing.");
  const real = realPlace(folder, path);
  if ("refused" in real) return refuse(real.refused);
  const { place } = real;
  if (name === "read_file") {
    return { decision: mayRead(folder, place), text: "It wants to read outside its folder.", detail: place, run: async () => {
      if (statSync(place).isDirectory()) return done(readdirSync(place, { withFileTypes: true }).map((item) => item.name + (item.isDirectory() ? "/" : "")).join("\n") || "The folder is empty.");
      const content = readFileSync(place, "utf8");
      return done(content.length > 60_000 ? `${content.slice(0, 60_000)}\n… the rest was left out` : content);
    } };
  }
  if (name === "find_in_files") {
    const wanted = text("text");
    if (!wanted) return refuse("The argument text is missing.");
    return { decision: mayRead(folder, place), text: "It wants to search outside its folder.", detail: `${place}\n${wanted}`, run: async () => done(find(place, folder, wanted)) };
  }
  const content = text("content");
  if (content === undefined) return refuse("The argument content is missing.");
  let before: string | undefined;
  // Outside the folder nothing is read before the person has answered.
  if (mayRead(folder, place).may === "yes") try { before = readFileSync(place, "utf8"); } catch { /* It is a new file. */ }
  return { decision: mayWrite(folder, place, mode), text: before === undefined ? "It wants to write a file." : "It wants to change a file.", detail: `${place}\n\n${difference(before, content)}`, run: async () => {
    mkdirSync(dirname(place), { recursive: true });
    writeFileSync(place, content);
    return done(`Written: ${relative(folder, place)}`);
  } };
}
