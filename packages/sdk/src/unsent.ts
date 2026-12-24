import { addressOfOutput, isRecord, replacingPatch, type ClientMessage, type PlainRecord } from "@f1/protocol";
import { isSameData } from "./same-data.ts";

/** How many values and events are kept while there is no contact. Then the oldest are lost. */
const mostKept = 1000;

interface KeptValue {
  readonly id: string;
  readonly output: string;
  /** What is different from the value before it, as a patch. */
  readonly change: unknown;
  /** The whole value. */
  readonly value: unknown;
  readonly ts: number;
}

interface KeptEvent {
  readonly id: string;
  readonly event: string;
  readonly data: unknown;
  readonly ts: number;
  /** Whether it was among the latest messages. */
  isSent: boolean;
}

/**
 * Keeps what the author sends while there is no contact with F1, so that it can be recorded afterwards. After `begin`, it is told about every value
 * and event. `messages` gives what tells F1 about them, and `done` ends it when F1 has got them all. Without a connection that has been
 * lost, it does nothing.
 *
 * F1 is first told how each object was when the contact was lost, and then every change in order. It then sees for itself that nothing is
 * missing in between. This works also if F1 has been restarted, and if it is told twice, since everything has its time. An event can then be there twice.
 */
export interface Unsent {
  /** The contact is lost. `objects` is how they all are now, with the times of their values, and `needed` are the addresses of the events that F1 had asked for. */
  begin(objects: Iterable<[id: string, object: PlainRecord]>, needed: Iterable<string>): void;
  /** An object has been announced that was not there when the contact was lost. Its values have their times too. */
  addObject(id: string, object: PlainRecord): void;
  hasObject(id: string): boolean;
  /** An output has a new value. `output` and `before` are the whole of it, with the time if the author gave one. */
  addValue(id: string, name: string, output: PlainRecord, before: unknown): void;
  addEvent(id: string, name: string, data: unknown, ts: number | undefined): void;
  removeObject(id: string): void;
  /** `objects` is how they are now. Nothing is forgotten, since the contact can be lost again before F1 has got them. */
  messages(objects: Iterable<[id: string, object: PlainRecord]>): ClientMessage[];
  /** F1 has got the messages. Returns those about events that have happened since then, before F1 had asked for them again. */
  done(): ClientMessage[];
}

/** `now` is what the clock of F1 shows, for what the author gives no time. */
export function createUnsent(now: () => number): Unsent {
  /** How each object was at first. `undefined` as long as there is contact. */
  let first: Map<string, PlainRecord> | undefined;
  let needed = new Set<string>();
  let kept: (KeptValue | KeptEvent)[] = [];
  /** Of each output that has lost values: when the first of them was measured, and the last of them. */
  let lost = new Map<string, { since: number; last: KeptValue }>();

  function keep(entry: KeptValue | KeptEvent) {
    kept.push(entry);
    if (kept.length <= mostKept) return;
    const oldest = kept.shift()!;
    if (!("output" in oldest)) return;
    const address = addressOfOutput(oldest.id, oldest.output);
    lost.set(address, { since: lost.get(address)?.since ?? oldest.ts, last: oldest });
  }

  const eventMessage = ({ id, event, data, ts }: KeptEvent): ClientMessage => ({ op: "emit", address: addressOfOutput(id, event), data, ts });
  const valueMessage = (id: string, output: string, value: unknown, ts: number): ClientMessage => ({ op: "patch", address: id, data: { outputs: { [output]: { value, ts } } } });

  /** What has happened to an object, in order. Of what was lost, only from when and until when nothing is known. */
  function changesOf(id: string, entries: readonly (KeptValue | KeptEvent)[]): ClientMessage[] {
    const losses = [...lost.values()].filter(({ last }) => last.id === id);
    return [
      ...losses.flatMap(({ since, last: { output, value, ts } }) => [valueMessage(id, output, null, since), valueMessage(id, output, value ?? null, ts)]),
      ...entries.map((entry) => {
        if ("output" in entry) return valueMessage(id, entry.output, entry.change, entry.ts);
        entry.isSent = true;
        return eventMessage(entry);
      }),
    ];
  }

  return {
    begin(objects, neededNow) {
      // It can be lost again before F1 has been told, and then the earlier state is the one that F1 knows.
      first ??= new Map(objects);
      needed = new Set([...needed, ...neededNow]);
    },
    addObject: (id, object) => void first?.set(id, object),
    hasObject: (id) => first === undefined || first.has(id),
    addValue(id, output, { value, ts }, before) {
      const previous = isRecord(before) ? before : {};
      if (!first || (isSameData(value, previous.value) && ts === previous.ts)) return;
      keep({ id, output, value, change: value === undefined ? null : replacingPatch(previous.value, value), ts: typeof ts === "number" ? ts : now() });
    },
    addEvent(id, event, data, ts) {
      if (first && needed.has(addressOfOutput(id, event))) keep({ id, event, data: structuredClone(data), ts: ts ?? now(), isSent: false });
    },
    removeObject(id) {
      first?.delete(id);
      kept = kept.filter((entry) => entry.id !== id);
      for (const [address, { last }] of lost) if (last.id === id) lost.delete(address);
    },
    messages(objects) {
      const byObject = Map.groupBy(kept, ({ id }) => id);
      return [...objects].flatMap(([id, object]): ClientMessage[] => {
        const changes = changesOf(id, byObject.get(id) ?? []);
        const before = first?.get(id);
        // Also after the changes, since something else than the values can be different.
        const asItIs: ClientMessage = { op: "set", address: id, data: object };
        return before && changes.length > 0 ? [{ op: "set", address: id, data: before }, ...changes, asItIs] : [asItIs];
      });
    },
    done() {
      const late = kept.filter((entry) => "event" in entry && !entry.isSent).map((entry) => eventMessage(entry as KeptEvent));
      first = undefined;
      needed = new Set();
      kept = [];
      lost = new Map();
      return late;
    },
  };
}
