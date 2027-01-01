import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { LogLine } from "@f1/core";

/** How many lines are kept. */
const mostLines = 2000;

/** The latest lines of the log, in the memory and in a file, so that they are there after a restart of the computer too. Get one with `openLogFile`. */
export interface LogFile {
  latest(): readonly LogLine[];
  add(line: LogLine): void;
}

/** Each line of the file is one of the log in JSON. The file grows to twice as many as are kept, and is then written again. */
export function openLogFile(file: string, most = mostLines): LogFile {
  let lines = readSaved(file);
  let inFile = lines.length;
  let canSave = true;
  lines = lines.slice(-most);

  function save(run: () => void) {
    if (!canSave) return;
    try {
      run();
    } catch (error) {
      // The log goes on without the file. It is not said in the log, which would save it again.
      canSave = false;
      console.error(`The log cannot be saved in "${file}". ${error instanceof Error ? error.message : error}`);
    }
  }
  save(() => mkdirSync(dirname(file), { recursive: true }));

  return {
    latest: () => lines,
    add(line) {
      lines.push(line);
      if (lines.length > most) lines = lines.slice(-most);
      if (++inFile <= 2 * most) return save(() => appendFileSync(file, `${JSON.stringify(line)}\n`));
      inFile = lines.length;
      save(() => {
        writeFileSync(`${file}.new`, lines.map((each) => `${JSON.stringify(each)}\n`).join(""));
        renameSync(`${file}.new`, file);
      });
    },
  };
}

/** A line that is only half written, since the computer was turned off, is left out. */
function readSaved(file: string): LogLine[] {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return [];
  }
  return text.split("\n").flatMap((line) => {
    try {
      const { ts, source, isError, text: written } = JSON.parse(line);
      return typeof ts === "number" && typeof source === "string" && typeof written === "string" ? [{ ts, source, isError: isError === true, text: written }] : [];
    } catch {
      return [];
    }
  });
}
