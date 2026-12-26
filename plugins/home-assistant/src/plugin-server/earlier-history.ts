import { F1Error, type EarlierHistory, type HistoryEntry, type HistoryPeriod } from "@f1/sdk";
import type { HistoryQuestion } from "./devices.ts";
import { createEntityPorts, ownPortOf, type PortsOfEntity } from "./entity-ports.ts";
import { milliseconds, type CompressedState, type EntityState } from "./entity-states.ts";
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
/** Shorter rests are saved up to one of this length, in milliseconds, since a timer cannot be trusted with less. */
const shortestRest = 20;

/** The attributes that say how the entity was. The others, such as what a lamp is able to do, are not in the history, and are taken from how it is now. */
const attributesThatChange = ["brightness", "color_temp_kelvin", "rgb_color", "event_type"];

export interface EarlierHistoryOptions {
  command: HomeAssistantConnection["command"];
  /** How the entity is now. */
  stateOf(entityId: string): EntityState | undefined;
  /** The value of an output of F1 that was the last to be known before a moment. */
  lastKnown(address: string, before: number): Promise<{ value: unknown } | undefined>;
  /** How long it leaves Home Assistant alone after each answer, as a multiple of how long the answer took. */
  rest: number;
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
  /** What the output was then. It stays so until Home Assistant says another. */
  held: unknown;
}

/**
 * Finds out what the outputs of devices were before, from what Home Assistant has recorded. `createEarlierHistory` gives the function that answers F1. Each
 * answer is about as much as Home Assistant can give without holding up others, and says how far it goes. It remembers where it is, so whoever asks at the same time
 * needs one of its own.
 *
 * Every change is there for some days. Before that, a number can have one average for each hour, and everything else has nothing.
 *
 * An output keeps its value while Home Assistant does not say one, as it does when the plugin shows it live.
 */
export function createEarlierHistory({ command, stateOf, lastKnown, rest }: EarlierHistoryOptions): (question: HistoryQuestion) => Promise<EarlierHistory> {
  let progress: Progress | undefined;
  /** How long Home Assistant is still to be left alone, in milliseconds. */
  let restLeft = 0;

  async function ask(type: string, fields: object): Promise<Record<string, unknown[]>> {
    if (restLeft >= shortestRest) await Bun.sleep(restLeft);
    if (restLeft >= shortestRest) restLeft = 0;
    const began = performance.now();
    try {
      return (await command(type, fields)) as Record<string, unknown[]>;
    } finally {
      restLeft += (performance.now() - began) * rest;
    }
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

  /** The whole hours up to the end of the period, and also those just before it, which say what the output was when it began. */
  async function hoursOf(entityId: string, { from, to }: HistoryPeriod): Promise<HourOfOutput[]> {
    if (Math.ceil(from / hour) * hour + hour > to) return [];
    const answer = await ask("recorder/statistics_during_period", {
      // With the hour before, whose reading a meter began at.
      start_time: new Date(from - 2 * hour).toISOString(),
      end_time: new Date(to).toISOString(),
      statistic_ids: [entityId],
      period: "hour",
      types: ["mean", "min", "max", "state"],
    });
    return readHours((answer[entityId] ?? []) as StatisticsRow[]).filter(({ entry }) => entry.until <= to);
  }

  return async ({ entityId, output, address, asShown, period: { from, to } }) => {
    const now = stateOf(entityId);
    if (now === undefined) throw new F1Error("not-found", `Home Assistant has no "${entityId}"`);
    const described = asShown(createEntityPorts(entityId, { state: now }, cannotCall).ports).definition.outputs[output];
    const isEvent = described?.portType === "event";
    const hasHours = domainOf(entityId) === "sensor" && isNumber(described?.valueType);

    const key = `${entityId} ${output}`;
    const before = progress?.key === key && progress.to === from ? progress : undefined;
    /** What it was when the period began, which only a state has. */
    const heldBefore = async () => (before ? before.held : (await lastKnown(address, from))?.value);

    const changesFrom = Math.floor((Date.now() - changesKeptFor) / hour) * hour;
    if (from < changesFrom) {
      if (!hasHours) return { entries: [{ ts: from, missing: true, until: Math.min(to, changesFrom) }], to: Math.min(to, changesFrom) };
      const end = Math.min(to, changesFrom, Math.floor((from + statisticsPiece) / hour) * hour);
      const { entries, held } = withoutGaps(await hoursOf(entityId, { from, to: end }), await heldBefore(), { from, to: end });
      progress = { key, to: end, pieceLength: firstPiece, held };
      return { entries, to: end };
    }

    const pieceLength = before?.pieceLength ?? firstPiece;
    const end = Math.min(to, from + pieceLength);
    const states = await changesOf(entityId, { from, to: end }, ["light", "event"].includes(domainOf(entityId)));
    const nextLength = states.length < smallAnswer ? Math.min(pieceLength * 2, longestPiece) : states.length > largeAnswer ? Math.max(pieceLength / 2, shortestPiece) : pieceLength;
    const known = states[0]?.updatedAt ?? end;
    if (isEvent) {
      progress = { key, to: end, pieceLength: nextLength, held: undefined };
      return { entries: [...(known > from ? [{ ts: from, missing: true, until: Math.min(known, end) } as const] : []), ...eventsIn(entityId, states, output)].filter(({ ts }) => ts >= from), to: end };
    }

    // What has been deleted already can still be there as hours.
    const hours = hasHours && known > from ? await hoursOf(entityId, { from, to: known }) : [];
    const earlier = hours.length > 0 ? withoutGaps(hours, await heldBefore(), { from, to: known }) : { entries: [], held: await heldBefore() };
    const read = domainOf(entityId) === "light" ? readerOf(entityId, asShown, output) : readerOfText(entityId, asShown, output);
    const changes = valuesIn(states, read, { ts: earlier.entries.length > 0 ? known : from, value: earlier.held });
    const last = changes.at(-1);
    progress = { key, to: end, pieceLength: nextLength, held: last && "value" in last ? last.value : undefined };
    return { entries: [...earlier.entries, ...changes], to: end };
  };
}

/**
 * What an output was in a state. No value means that Home Assistant did not say it, so that the output stayed what it was. With `isNone` it did say it, and there
 * is none, such as the percentage of a setting that is not set.
 */
type ReadOutput = (state: EntityState) => { value?: unknown; ts: number; isNone?: boolean };

const cannotCall = () => Promise.reject(new Error("This is about how it was before"));

function isKnown({ state }: EntityState): boolean {
  return state !== "unavailable" && state !== "unknown";
}

function readerOf(entityId: string, asShown: (ports: PortsOfEntity) => PortsOfEntity, output: string): ReadOutput {
  return (state) => {
    const { ports } = createEntityPorts(entityId, { state }, cannotCall);
    const { value, ts } = asShown(ports).outputs[output] ?? { ts: state.updatedAt };
    const own = ownPortOf(ports, output);
    return { value, ts, isNone: value === undefined && own !== undefined && ports.outputs[own]!.value !== undefined };
  };
}

/** When only the text of the state counts, the same text always means the same. A sensor can have thousands of them. */
function readerOfText(...about: Parameters<typeof readerOf>): ReadOutput {
  const read = readerOf(...about);
  const known = new Map<string, ReturnType<ReadOutput>>();
  return (state) => ({ ...known.getOrInsertComputed(state.state, () => read(state)), ts: state.changedAt });
}

/** The changes of an output, in the order of time. `held` is what it was when they began, if that is known. */
function valuesIn(states: readonly EntityState[], read: ReadOutput, held: { ts: number; value?: unknown }): HistoryEntry[] {
  const entries: HistoryEntry[] = held.value === undefined ? [] : [{ ts: held.ts, value: held.value }];
  let latest = held.value;
  for (const state of states.filter(isKnown)) {
    const { value, ts, isNone } = read(state);
    if (value === undefined && !isNone) continue;
    if (entries.length > 0 && Bun.deepEquals(value, latest)) continue;
    latest = value;
    const last = entries.at(-1);
    // When the contact returns, Home Assistant can say that the state is from before it was lost.
    const time = Math.max(ts, last?.ts ?? ts);
    // What it says of a moment counts, and not what was before.
    if (last?.ts === time) entries.pop();
    entries.push(value === undefined ? { ts: time, missing: true } : { ts: time, value });
  }
  return entries;
}

/** Each event once. Home Assistant has the latest as the state of the entity, and says it again when it has been restarted. */
function eventsIn(entityId: string, states: readonly EntityState[], output: string): HistoryEntry[] {
  const entries: { ts: number; value: unknown }[] = [];
  for (const state of states.filter(isKnown)) {
    const event = createEntityPorts(entityId, { state }, cannotCall).ports.events[output];
    const last = entries.at(-1);
    if (!event || event.ts === 0 || (last && (event.ts < last.ts || (event.ts === last.ts && event.data === last.value)))) continue;
    entries.push({ ts: event.ts, value: event.data ?? null });
  }
  return entries;
}

type CompactedNumber = Extract<HistoryEntry, { known: number }> & { until: number };

/** An hour, and what the output was when it ended. */
interface HourOfOutput {
  entry: CompactedNumber;
  atEnd: number;
}

/**
 * The hours within the period, with what the output stayed at wherever there is none. `held` is what it was before all of them. Nothing is said about the time before
 * the first value that is known.
 */
function withoutGaps(hours: readonly HourOfOutput[], held: unknown, { from, to }: HistoryPeriod): { entries: HistoryEntry[]; held: unknown } {
  const entries: HistoryEntry[] = [];
  let latest = held;
  let reached = from;
  const stayUntil = (until: number) => {
    if (typeof latest === "number" && until > reached) entries.push({ ts: reached, until, known: until - reached, count: 0, average: latest, min: latest, max: latest });
    reached = until;
  };
  for (const { entry, atEnd } of hours) {
    if (entry.ts >= from) {
      stayUntil(entry.ts);
      entries.push(entry);
      reached = entry.until;
    } else if (entry.until > from) continue;
    latest = atEnd;
  }
  stayUntil(to);
  return { entries, held: latest };
}

/**
 * An hour of a meter lies between the reading before it and its own. When the meter has begun again from zero, or nothing is known of the hour before, only its own
 * reading counts. How often the number changed is not known. Of an hour with an average, that is also the best guess of what it ended with.
 */
function readHours(rows: readonly StatisticsRow[]): HourOfOutput[] {
  return rows.flatMap(({ start, end, mean, min, max, state }, index): HourOfOutput[] => {
    const hour = { ts: start, until: end, known: end - start, count: 0 };
    if (typeof mean === "number") return [{ entry: { ...hour, average: mean, min: Math.min(min ?? mean, mean), max: Math.max(max ?? mean, mean) }, atEnd: mean }];
    if (typeof state !== "number") return [];
    const before = rows[index - 1];
    const first = before?.end === start && typeof before.state === "number" && before.state <= state ? before.state : state;
    return [{ entry: { ...hour, average: (first + state) / 2, min: first, max: state }, atEnd: state }];
  });
}

function isNumber(valueType: unknown): boolean {
  return valueType === "number@1" || (typeof valueType === "object" && valueType !== null && "type" in valueType && valueType.type === "number@1");
}
