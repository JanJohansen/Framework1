/**
 * Decides what the agent may do without asking. What it cannot decide is asked about or refused, and never allowed by itself.
 * Used by the harness before each tool, with the mode that holds at that moment.
 */
import { lstatSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { Mode } from "./src/types.ts";

export type Decision = { may: "yes"; because: string } | { may: "ask" | "no"; because: string };

/** The place that a path really leads to, after links have been followed, or why that cannot be said. */
export function realPlace(folder: string, path: string): { place: string } | { refused: string } {
  if (path.includes("\0")) return { refused: "The path has a character that is not allowed." };
  // Only looking at such a path contacts the other computer, and signs in to it.
  if (/^[\\/]{2}/.test(path)) return { refused: "Paths on other computers are not used." };
  // Windows reads "file:stream", "folder. " and "NUL" as something else than they look like.
  const parts = path.replace(/^[a-z]:/i, "").split(/[\\/]/);
  if (parts.some((part) => part.includes(":") || (/[. ]$/.test(part) && part !== "." && part !== "..") || /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(part))) return { refused: "Windows does not read this path as it is written." };
  let existing = resolve(folder, path);
  const missing: string[] = [];
  for (;;) {
    try {
      lstatSync(existing);
      break;
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) return { refused: "It cannot be seen where the path leads." };
      if (dirname(existing) === existing) return { refused: "The path does not exist." };
      missing.unshift(basename(existing));
      existing = dirname(existing);
    }
  }
  try {
    return { place: join(realpathSync.native(existing), ...missing) };
  } catch {
    return { refused: "The path is a link that leads nowhere." };
  }
}

export function isInside(folder: string, place: string): boolean {
  const way = relative(realpathSync.native(folder), place);
  return way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

export function mayRead(folder: string, place: string): Decision {
  return isInside(folder, place) ? { may: "yes", because: "Inside the folder" } : { may: "ask", because: "It is outside the folder of the project." };
}

export function mayWrite(folder: string, place: string, mode: Mode): Decision {
  if (mode === "Plan") return { may: "no", because: "The mode is Plan, in which nothing is edited. Present your plan instead." };
  if (!isInside(folder, place)) return { may: "ask", because: "It is outside the folder of the project." };
  // Git runs programs that are named in its own files.
  if (relative(realpathSync.native(folder), place).split(sep).some((part) => part.toLowerCase() === ".git")) return { may: "ask", because: "It belongs to Git, which can run what is written there." };
  return mode === "Accept edits" ? { may: "yes", because: "The mode is Accept edits" } : { may: "ask", because: "The mode is Manual." };
}

export function mayRun(command: string, allowed: readonly string[], mode: Mode): Decision {
  if (allowed.includes(command)) return { may: "yes", because: "It is on the list of commands" };
  if (mode === "Plan") return { may: "no", because: "The mode is Plan, in which only commands on the list are run." };
  return { may: "ask", because: "It is not on the list of commands." };
}
