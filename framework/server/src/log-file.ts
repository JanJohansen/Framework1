import { appendFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { LogLine } from "@f1/core";

/** How many lines are kept. */
const mostLines = 2000;
/** In milliseconds. How long after a failure it is tried again to save them, such as when the disk was full. */
const tryAgainAfter = 60_000;

/** The latest lines of the log, in the memory and in a file, so that they are there after a restart of the computer too. Get one with `openLogFile`. */
export interface LogFile {
  latest(): readonly LogLine[];
  add(line: LogLine): void;
}

/** Each line of the file is one of the log in JSON. The file grows to twice as many as are kept, and is then written again. So it is when saving works again after a failure. */
export function openLogFile(file: string, most = mostLines, now = Date.now): LogFile {
  let lines = readSaved(file);
  let inFile = lines.length;
  /** When it last failed, for as long as the file lacks something. */
  let failedAt: number | undefined;
  lines = lines.slice(-most);

  function save(run: () => void) {
    try {
      run();
      failedAt = undefined;
    } catch (error) {
      // The log goes on without the file. It is not said in the log, which would save it again.
      if (failedAt === undefined) console.error(`The log cannot be saved in "${file}". ${error instanceof Error ? error.message : error}`);
      failedAt = now();
    }
  }
  const makeFolder = () => mkdirSync(dirname(file), { recursive: true });
  function writeAll() {
    try {
      writeFileSync(`${file}.new`, lines.map((each) => `${JSON.stringify(each)}\n`).join(""));
      renameSync(`${file}.new`, file);
    } catch (error) {
      // What was written of it takes space that is needed.
      rmSync(`${file}.new`, { force: true });
      throw error;
    }
    inFile = lines.length;
  }
  save(makeFolder);

  return {
    latest: () => lines,
    add(line) {
      lines.push(line);
      if (lines.length > most) lines = lines.slice(-most);
      if (failedAt !== undefined) {
        // All of them, since some are missing and the last one can be half written.
        if (now() - failedAt >= tryAgainAfter) save(() => (makeFolder(), writeAll()));
      } else if (++inFile <= 2 * most) save(() => appendFileSync(file, `${JSON.stringify(line)}\n`));
      else save(writeAll);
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
