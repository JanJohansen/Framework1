import { clockText, momentText } from "@f1/sdk";

/** The time of a line, as the setting `time` of the block Log says. Empty when there is to be none. */
export function lineTime(ts: number, format: string): string {
  if (format === "none") return "";
  if (format === "utc") return new Date(ts).toISOString();
  if (format === "local") return momentText(ts, "milliseconds");
  return clockText(ts, format === "milliseconds" ? "milliseconds" : "seconds");
}
