/** The log as a file, for a spreadsheet or a program. Both have the lines of the page, with the latest first, and the times in UTC. */
import type { LogLine } from "./drawing.ts";

const timeOf = (time: number) => new Date(time).toISOString();

/** JSON Lines: one object in each line. The value is as F1 has it, and not the word for it. Several events that are summed up have `until` and `count` instead. */
export function jsonLinesOf(log: readonly LogLine[]): string {
  return log
    .map(({ at, until, output, count, value }) => {
      const what = until === undefined ? { value } : { until: timeOf(until), count };
      return `${JSON.stringify({ time: timeOf(at), object: output.objectName, port: output.label, address: output.address, ...what })}\n`;
    })
    .join("");
}

/** CSV with commas, and with the values in the words of the page. */
export function csvOf(log: readonly LogLine[]): string {
  const rows = log.map(({ at, until, output, text }) => [timeOf(at), until === undefined ? "" : timeOf(until), output.objectName, output.label, output.address, text]);
  // Without the mark at the beginning, Excel does not see that it is UTF-8.
  return `\uFEFF${[["Time", "Until", "Object", "Port", "Address", "Value"], ...rows].map((row) => `${row.map(cellOf).join(",")}\r\n`).join("")}`;
}

/**
 * A spreadsheet runs a text that begins like a formula, and names and texts can come from strangers, such as those on a TeamSpeak server. An
 * apostrophe makes it a text. A number can begin with a sign.
 */
function cellOf(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) && !Number.isFinite(Number(text)) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Such as `F1 log 2026-12-25 09.05 to 2026-12-26 14.05.csv`, in the time of the reader. Windows allows no colon. */
export function fileNameOf(from: number, to: number, ending: "csv" | "jsonl"): string {
  const textOf = (time: number) => {
    const date = new Date(time);
    const two = (number: number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}.${two(date.getMinutes())}`;
  };
  return `F1 log ${textOf(from)} to ${textOf(to)}.${ending}`;
}
