import { addressOfOutput, durationText, F1Error, momentText, periodText, type HistoryEntry } from "../index.ts";
import { valueForAgent } from "./texts.ts";
import type { Tool } from "./tool.ts";

const usualHours = 24;
const usualMost = 100;
const timeForm = "2026-12-26 14:05";

export const readHistory: Tool = {
  name: "read_history",
  plugin: "f1",
  level: "look",
  title: "Read history",
  description: `Reads what an output was earlier, or when an event happened, such as why something turned on last night. Without a time, it is about the last ${usualHours} hours. A state holds until the next line. When there is much, each line stands for a period. Only outputs that are recorded have a history.`,
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string", description: "The ID of the object" },
      output: { type: "string", description: "The name of the output, such as temperature" },
      hours: { type: "number", exclusiveMinimum: 0, description: "How far back from now, or from to if that is given" },
      from: { type: "string", description: `The local time of the home, such as ${timeForm}. Used instead of hours` },
      to: { type: "string", description: "Written in the same way. It is now if it is left out" },
      most: { type: "integer", minimum: 5, maximum: 1000, description: `The most lines to get. ${usualMost} if it is left out` },
    },
    required: ["id", "output"],
    additionalProperties: false,
  },
  async run(f1, { id, output, hours = usualHours, from: givenFrom, to: givenTo, most = usualMost }) {
    const to = givenTo === undefined ? Date.now() : timeFrom(givenTo);
    const from = givenFrom === undefined ? to - hours * 3_600_000 : timeFrom(givenFrom);
    if (from >= to) throw new F1Error("invalid", "from must be before to");
    // The object can be gone while its history is still there.
    const described = await f1.describe(id).catch(() => undefined);
    const valueType = (described?.outputs[output] as { valueType?: unknown } | undefined)?.valueType;
    // Until now is asked for without an end, since the clock of F1 decides what now is.
    const history = await f1.get(addressOfOutput(id, output), { history: { from, ...(givenTo !== undefined && { to }), maxEntries: most } });
    const title = `${id}, ${output}, ${periodText(from, to)}, in the time zone ${Intl.DateTimeFormat().resolvedOptions().timeZone}`;
    if (history.entries.length === 0) return { text: `${title}\n${history.recording === "off" ? "This output is not recorded" : "Nothing is recorded in this time"}` };
    const lines = [title, ...(history.isCut ? ["There is more before the first line, which was left out"] : []), ...history.entries.map((entry) => entryLine(entry, valueType))];
    return { text: lines.join("\n") };
  },
};

function entryLine(entry: HistoryEntry, valueType: unknown): string {
  if ("missing" in entry) return `${momentText(entry.ts)}  not known${entry.until === undefined ? "" : ` until ${momentText(entry.until)}`}`;
  if ("value" in entry) return `${momentText(entry.ts)}  ${entry.value === null ? "happened" : valueForAgent(entry.value, valueType)}`;
  const { ts, until, known, count, average, min, max, durations } = entry;
  const shown = (value: unknown) => valueForAgent(value, valueType);
  const parts = [
    average !== undefined && `average ${shown(average)}, from ${shown(min)} to ${shown(max)}`,
    ...(durations ?? []).map(({ value, duration }) => `${shown(value)} for ${durationText(duration)}`),
    `${count} changes`,
    known < until - ts && `known for ${durationText(known)}`,
  ];
  return `${momentText(ts)} – ${momentText(until)}  ${parts.filter(Boolean).join(", ")}`;
}

/** Fails for anything but the way that F1 writes times, since a guess would give the answer to another question. */
function timeFrom(written: string): number {
  const [, year, month, day, hours = "0", minutes = "0", seconds = "0"] = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d)(?::(\d\d))?)?$/.exec(written.trim()) ?? [];
  const time = new Date(Number(year), Number(month) - 1, Number(day), Number(hours), Number(minutes), Number(seconds));
  // JavaScript makes the 31st of February a day in March.
  if (year === undefined || time.getMonth() !== Number(month) - 1 || time.getDate() !== Number(day) || Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59) throw new F1Error("invalid", `"${written}" is not a time. Write it as ${timeForm}`);
  return time.getTime();
}
