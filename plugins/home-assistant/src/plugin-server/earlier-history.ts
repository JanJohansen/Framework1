import { F1Error, type EarlierHistory, type HistoryEntry, type HistoryPeriod } from "@f1/sdk";
import type { HistoryQuestion } from "./devices.ts";
import { createEntityPorts, type EntityPorts, type PortsOfEntity } from "./entity-ports.ts";
import { milliseconds, type CompressedState, type EntityState } from "./entity-states.ts";
import { isKept } from "./light.ts";
import type { HomeAssistantConnection } from "./home-assistant-connection.ts";
import { domainOf } from "./registry.ts";

const hour = 3_600_000;
const day = 24 * hour;

/** Home Assistant keeps every change for 10 days unless it is set up otherwise, and deletes what is older once each night. */
const changesKeptFor = 11 * day;
/** How long a time is asked about at once. A large answer holds up Home Assistant for everybody, so it begins with little, and takes more when the answers are small. */
const firstPiece = 6 * hour;
const shortestPiece = hour;
const longestPiece = day;
const smallAnswer = 500;
const largeAnswer = 10_000;
/** An hour is one row, so this is less than 9,000. */
const statisticsPiece = 365 * day;

/** The attributes that say how the entity was. The others, such as what a lamp is able to do, are not in the history, and are taken from how it is now. */
const attributesThatChange = ["brightness", "color_temp_kelvin", "rgb_color", "event_type"];

export interface EarlierHistoryOptions {
  command: HomeAssistantConnection["command"];
  /** How the entity is now. */
  stateOf(entityId: string): EntityState | undefined;
  /** The value of an output of F1 that was the last to be known before a moment. */
  lastKnown(address: string, before: number): Promise<{ value: unknown } | undefined>;
  /** The pause before each question to Home Assistant, in milliseconds. */
  pause: number;
}

/** An hour in the statistics of Home Assistant: an average with the lowest and the highest, or for a meter only its reading at the end. */
interface StatisticsRow {
  start: number;
  end: number;
  mean?: number | null;
  min?: number | null;
  max?: number | null;
  state?: number | null;
}

/** Where the answers about an output have come to. F1 asks about one output from the oldest to the latest, a piece at a time. */
interface Progress {
  key: string;
  to: number;
  pieceLength: number;
  /** How the entity was then. A lamp that is off does not say which colour it has, so that is known only from before. */
  ports?: EntityPorts;
  /** What the output was then, if it is one that stays when Home Assistant does not say it. */
  kept?: unknown;
}

/**
 * Finds out what the outputs of devices were before, from what Home Assistant has recorded. `createEarlierHistory` gives the function that answers F1. Each
 * answer is about as much as Home Assistant can give without holding up others, and says how far it goes. It remembers where it is, so whoever asks at the same time
 * needs one of its own.
 *
 * Every change is there for some days. Before that, a number can have one average for each hour, and everything else has nothing.
 */
export function createEarlierHistory({ command, stateOf, lastKnown, pause }: EarlierHistoryOptions): (question: HistoryQuestion) => Promise<EarlierHistory> {
  let progress: Progress | undefined;

  async function ask(type: string, fields: object): Promise<Record<string, unknown[]>> {
    await Bun.sleep(pause);
    return (await command(type, fields)) as Record<string, unknown[]>;
  }

  async function changesOf(entityId: string, { from, to }: HistoryPeriod, withAttributes: boolean): Promise<EntityState[]> {
    const answer = await ask("history/history_during_period", {
      start_time: new Date(from).toISOString(),
      end_time: new Date(to).toISOString(),
      entity_ids: [entityId],
      // It is on from the start, and leaves out changes.
      significant_changes_only: false,
      ...(!withAttributes && { minimal_response: true, no_attributes: true }),
    });
    const rows = (answer[entityId] ?? []) as Partial<CompressedState>[];
    const attributes = Object.fromEntries(Object.entries(stateOf(entityId)?.attributes ?? {}).filter(([name]) => !attributesThatChange.includes(name)));
    return rows.map(({ s = "unknown", a, lc, lu = lc ?? 0 }) => ({ state: s, attributes: { ...attributes, ...a }, changedAt: milliseconds(lc ?? lu), updatedAt: milliseconds(lu) }));
  }

  /** Only whole hours within the period. */
  async function hoursOf(entityId: string, { from, to }: HistoryPeriod): Promise<HistoryEntry[]> {
    if (Math.ceil(from / hour) * hour + hour > to) return [];
    const answer = await ask("recorder/statistics_during_period", {
      // With the hour before, whose reading a meter began at.
      start_time: new Date(from - 2 * hour).toISOString(),
      end_time: new Date(to).toISOString(),
      statistic_ids: [entityId],
      period: "hour",
      types: ["mean", "min", "max", "state"],
    });
    return entriesOfHours((answer[entityId] ?? []) as StatisticsRow[]).filter((entry) => entry.ts >= from && "until" in entry && entry.until! <= to);
  }

  return async ({ entityId, output, address, asShown, period: { from, to } }) => {
    const now = stateOf(entityId);
    if (now === undefined) throw new F1Error("not-found", `Home Assistant has no "${entityId}"`);
    const described = asShown(createEntityPorts(entityId, { state: now }, cannotCall).ports).definition.outputs[output];
    const isEvent = described?.portType === "event";
    const hasHours = domainOf(entityId) === "sensor" && isNumber(described?.valueType);

    const changesFrom = Math.floor((Date.now() - changesKeptFor) / hour) * hour;
    if (from < changesFrom) {
      const end = Math.min(to, changesFrom, hasHours ? from + statisticsPiece : Infinity);
      return { entries: hasHours ? await hoursOf(entityId, { from, to: end }) : [{ ts: from, missing: true, until: end }], to: end };
    }

    const key = `${entityId} ${output}`;
    const before = progress?.key === key && progress.to === from ? progress : undefined;
    const pieceLength = before?.pieceLength ?? firstPiece;
    const end = Math.min(to, from + pieceLength);
    const withAttributes = ["light", "event"].includes(domainOf(entityId));
    const states = await changesOf(entityId, { from, to: end }, withAttributes);
    const ports = withAttributes ? (before?.ports ?? firstPorts(entityId, states)) : undefined;
    const read = ports ? readerWithAttributes(ports, asShown, output) : readerOfText(entityId, asShown, output);
    if (isKept(entityId, output)) {
      // The colour of a lamp that was off when this began is known only from before.
      const held = before ? before.kept : (await lastKnown(address, from))?.value;
      const entries = valuesThatStay(states, read, { ts: from, value: held });
      progress = { key, to: end, ports, pieceLength, kept: entries.findLast((entry) => "value" in entry)?.value };
      return { entries, to: end };
    }
    progress = { key, to: end, ports, pieceLength: states.length < smallAnswer ? Math.min(pieceLength * 2, longestPiece) : states.length > largeAnswer ? Math.max(pieceLength / 2, shortestPiece) : pieceLength };

    const known = states[0]?.updatedAt ?? end;
    if (isEvent) return { entries: [...(known > from ? [{ ts: from, missing: true, until: Math.min(known, end) } as const] : []), ...eventsIn(states, ports, output)].filter(({ ts }) => ts >= from), to: end };
    // What has been deleted already can still be there as hours.
    const earlier = hasHours && known > from ? await hoursOf(entityId, { from, to: known }) : [];
    return { entries: [...earlier, ...valuesIn(states, read)], to: end };
  };
}

/** What an output was in a state. No value means that it was not known. */
type ReadOutput = (state: EntityState) => { value?: unknown; ts: number };

const cannotCall = () => Promise.reject(new Error("This is about how it was before"));

/** One that begins without a state that makes sense has its ports from the first that does. */
function firstPorts(entityId: string, states: readonly EntityState[]): EntityPorts | undefined {
  const first = states.find(isKnown);
  return first && createEntityPorts(entityId, { state: first }, cannotCall);
}

function isKnown({ state }: EntityState): boolean {
  return state !== "unavailable" && state !== "unknown";
}

function readerWithAttributes(ports: EntityPorts, asShown: (ports: PortsOfEntity) => PortsOfEntity, output: string): ReadOutput {
  return (state) => {
    ports.update({ state });
    return asShown(ports.ports).outputs[output] ?? { ts: state.updatedAt };
  };
}

/** When only the text of the state counts, the same text always means the same. A sensor can have thousands of them. */
function readerOfText(entityId: string, asShown: (ports: PortsOfEntity) => PortsOfEntity, output: string): ReadOutput {
  const values = new Map<string, unknown>();
  return (state) => ({ value: values.getOrInsertComputed(state.state, () => asShown(createEntityPorts(entityId, { state }, cannotCall).ports).outputs[output]?.value), ts: state.changedAt });
}

/** The changes of an output that keeps its value, also while there is no contact with the lamp. `held` is what it was when they began. */
function valuesThatStay(states: readonly EntityState[], read: ReadOutput, held: { ts: number; value?: unknown }): { ts: number; value: unknown }[] {
  const entries = held.value === undefined ? [] : [{ ts: held.ts, value: held.value }];
  for (const state of states.filter(isKnown)) {
    const { value, ts } = read(state);
    const last = entries.at(-1);
    if (value === undefined || (last && Bun.deepEquals(value, last.value))) continue;
    entries.push({ ts: Math.max(ts, last?.ts ?? ts), value });
  }
  return entries;
}

/** The changes of an output, in the order of time. */
function valuesIn(states: readonly EntityState[], read: ReadOutput): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  let latest: unknown;
  for (const state of states) {
    const { value, ts } = isKnown(state) ? read(state) : { value: undefined, ts: state.changedAt };
    if (entries.length > 0 && Bun.deepEquals(value, latest)) continue;
    latest = value;
    // When the contact returns, Home Assistant can say that the state is from before it was lost.
    const time = Math.max(ts, entries.at(-1)?.ts ?? ts);
    entries.push(value === undefined ? { ts: time, missing: true } : { ts: time, value });
  }
  return entries;
}

/** Each event once. Home Assistant has the latest as the state of the entity, and says it again when it has been restarted. */
function eventsIn(states: readonly EntityState[], ports: EntityPorts | undefined, output: string): HistoryEntry[] {
  const entries: { ts: number; value: unknown }[] = [];
  for (const state of states.filter(isKnown)) {
    ports!.update({ state });
    const event = ports!.ports.events[output];
    const last = entries.at(-1);
    if (!event || event.ts === 0 || (last && (event.ts < last.ts || (event.ts === last.ts && event.data === last.value)))) continue;
    entries.push({ ts: event.ts, value: event.data ?? null });
  }
  return entries;
}

/**
 * An hour of a meter lies between the reading before it and its own. When the meter has begun again from zero, or nothing is known of the hour before, only its own
 * reading counts. How often the number changed is not known.
 */
function entriesOfHours(rows: readonly StatisticsRow[]): HistoryEntry[] {
  return rows.flatMap(({ start, end, mean, min, max, state }, index): HistoryEntry[] => {
    const hour = { ts: start, until: end, known: end - start, count: 0 };
    if (typeof mean === "number") return [{ ...hour, average: mean, min: Math.min(min ?? mean, mean), max: Math.max(max ?? mean, mean) }];
    if (typeof state !== "number") return [];
    const before = rows[index - 1];
    const first = before?.end === start && typeof before.state === "number" && before.state <= state ? before.state : state;
    return [{ ...hour, average: (first + state) / 2, min: first, max: state }];
  });
}

function isNumber(valueType: unknown): boolean {
  return valueType === "number@1" || (typeof valueType === "object" && valueType !== null && "type" in valueType && valueType.type === "number@1");
}
