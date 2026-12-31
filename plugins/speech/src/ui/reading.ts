import { nextPart } from "../types/text-parts.ts";
import { spokenText } from "./spoken-text.ts";

/** Something that is said in writing. While it is still written, `isComplete` is false, and it comes again with the same ID and more text. */
export interface Saying {
  readonly id: string;
  readonly text: string;
  readonly isComplete?: boolean;
}

/**
 * Decides what is read aloud next of what is said in writing, also while it is still written. Give it each saying each time that it has changed, with `tell`, and ask for the next
 * part when there is time to say it. Get one with `createReading`.
 */
export interface Reading {
  tell(saying: Saying): void;
  /** The next part to be read, or nothing when nothing is ready yet. */
  next(): string | undefined;
  /** This one is not to be read. */
  skip(saying: Saying): void;
  /** Nothing of what has been told until now is to be read any more. */
  clear(): void;
}

interface Read {
  saying: Saying;
  /** How much of its text has been read, in characters, and in how many parts. */
  place: number;
  parts: number;
}

/** `canDivide` tells whether a text may be said in parts. A model that chooses another voice each time must say all at once. */
export function createReading({ canDivide }: { canDivide(): boolean }): Reading {
  /** In the order in which they were said. */
  const waiting = new Map<string, Read>();
  /** The IDs of those that are done with. */
  const passed = new Set<string>();
  const pass = (id: string) => {
    waiting.delete(id);
    passed.add(id);
  };

  /** The next part of one of them. An empty one has nothing that is worth hearing, such as code. */
  function partOf(read: Read): string | undefined {
    const { text, isComplete = true } = read.saying;
    if (!isComplete && !canDivide()) return undefined;
    const left = withoutCode(text.slice(read.place), isComplete);
    if (left === "") return undefined;
    const length = canDivide() ? nextPart(left, read.parts, { isComplete }) : left.length;
    if (length === 0) return undefined;
    const part = spokenText(text.slice(read.place, read.place + length));
    read.place += length;
    if (part) read.parts++;
    return part;
  }

  return {
    tell(saying) {
      if (passed.has(saying.id)) return;
      const known = waiting.get(saying.id);
      if (known) known.saying = saying;
      else waiting.set(saying.id, { saying, place: 0, parts: 0 });
    },
    next() {
      for (const [id, read] of waiting) {
        for (let part = partOf(read); part !== undefined; part = partOf(read)) if (part) return part;
        const isLast = [...waiting.keys()].at(-1) === id;
        // One that never became complete was interrupted, when something else has been said after it.
        if (!isLast || (read.saying.isComplete ?? true)) pass(id);
      }
      return undefined;
    },
    skip: ({ id }) => pass(id),
    clear() {
      for (const id of [...waiting.keys()]) pass(id);
    },
  };
}

/** The text with spaces instead of code, so that it is as long as before, and a full stop in the code ends no sentence. Code that is not complete ends the text. */
function withoutCode(text: string, isComplete: boolean): string {
  const blanked = text.replace(/```[\s\S]*?```/g, (code) => " ".repeat(code.length));
  const open = blanked.indexOf("```");
  if (open < 0) return blanked;
  return isComplete ? blanked.slice(0, open) + " ".repeat(blanked.length - open) : blanked.slice(0, open);
}
