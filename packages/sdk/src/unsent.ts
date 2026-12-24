import { addressOfOutput, isRecord, replacingPatch, type ClientMessage, type PlainRecord } from "@f1/protocol";
import { isSameData } from "./same-data.ts";

/** How many values and events are kept while there is no contact. Then the oldest are lost. */
const mostKept = 1000;

/** When something was measured or happened. The time of the author, or that of the clock here, which can be another than that of F1. */
interface Moment {
  readonly ts: number;
  readonly isOfAuthor: boolean;
}

interface KeptValue extends Moment {
  readonly id: string;
  readonly output: string;
  /** What is different from the value before it, as a patch. */
  readonly change: unknown;
  /** The whole value. */
  readonly value: unknown;
}

interface KeptEvent extends Moment {
  readonly id: string;
  readonly event: string;
  readonly data: unknown;
}

/**
 * Keeps what the author sends while there is no contact with F1, so that it can be recorded afterwards. After `begin`, it is told about every value
 * and event, and `finish` gives the messages that tell F1 about them. Without a connection that has been lost, it does nothing.
 *
 * F1 is first told how each object was when the contact was lost, and then every change in order. It then sees for itself that nothing is
 * missing in between.
 */
export interface Unsent {
  /** The contact is lost. `objects` is how they all are now, and `needed` are the addresses of the events that F1 had asked for. */
  begin(objects: Iterable<[id: string, object: PlainRecord]>, needed: Iterable<string>): void;
  /** An object has been announced that was not there when the contact was lost. */
  addObject(id: string, object: PlainRecord): void;
  hasObject(id: string): boolean;
  /** An output has a new value. `output` and `before` are the whole of it, with the time if the author gave one. */
  addValue(id: string, name: string, output: PlainRecord, before: unknown): void;
  addEvent(id: string, name: string, data: unknown, ts: number | undefined): void;
  removeObject(id: string): void;
  /** `objects` is how they are now, and `serverTime` what the clock of F1 shows. */
  finish(objects: Iterable<[id: string, object: PlainRecord]>, serverTime: number): ClientMessage[];
}

export function createUnsent(): Unsent {
  /** How each object was at first. `undefined` as long as there is contact. */
  let first: Map<string, PlainRecord> | undefined;
  let needed = new Set<string>();
  let kept: (KeptValue | KeptEvent)[] = [];
  /** Of each output that has lost values: when the first of them was measured, and the last of them. */
  let lost = new Map<string, { since: Moment; last: KeptValue }>();

  function keep(entry: KeptValue | KeptEvent) {
    kept.push(entry);
    if (kept.length <= mostKept) return;
    const oldest = kept.shift()!;
    if (!("output" in oldest)) return;
    const address = addressOfOutput(oldest.id, oldest.output);
    lost.set(address, { since: lost.get(address)?.since ?? oldest, last: oldest });
  }

  const momentOf = (ts: unknown): Moment => (typeof ts === "number" ? { ts, isOfAuthor: true } : { ts: Date.now(), isOfAuthor: false });

  return {
    begin(objects, neededNow) {
      // It can be lost again before F1 has been told, and then the earlier state is the one that F1 knows.
      if (first) return;
      first = new Map(objects);
      needed = new Set(neededNow);
    },
    addObject(id, object) {
      const outputs = Object.entries(isRecord(object.outputs) ? object.outputs : {}).map(([name, output]) => {
        return [name, isRecord(output) && output.value !== undefined && output.ts === undefined ? { ...output, ts: Date.now() } : output];
      });
      first?.set(id, { ...object, ...(outputs.length > 0 && { outputs: Object.fromEntries(outputs) }) });
    },
    hasObject: (id) => first === undefined || first.has(id),
    addValue(id, output, { value, ts }, before) {
      const previous = isRecord(before) ? before : {};
      if (!first || (isSameData(value, previous.value) && ts === previous.ts)) return;
      keep({ id, output, value, change: value === undefined ? null : replacingPatch(previous.value, value), ...momentOf(ts) });
    },
    addEvent(id, event, data, ts) {
      if (first && needed.has(addressOfOutput(id, event))) keep({ id, event, data: structuredClone(data), ...momentOf(ts) });
    },
    removeObject(id) {
      first?.delete(id);
      kept = kept.filter((entry) => entry.id !== id);
      for (const [address, { last }] of lost) if (last.id === id) lost.delete(address);
    },
    finish(objects, serverTime) {
      const clockError = serverTime - Date.now();
      const timeOf = ({ ts, isOfAuthor }: Moment) => (isOfAuthor ? ts : ts + clockError);
      const byObject = Map.groupBy(kept, ({ id }) => id);
      const messages: ClientMessage[] = [];
      for (const [id, object] of objects) {
        const entries = byObject.get(id);
        const before = first?.get(id);
        if (entries && before) {
          const valueMessage = (output: string, value: unknown, moment: Moment): ClientMessage => ({ op: "patch", address: id, data: { outputs: { [output]: { value, ts: timeOf(moment) } } } });
          messages.push({ op: "set", address: id, data: before });
          for (const { since, last } of lost.values()) {
            if (last.id === id) messages.push(valueMessage(last.output, null, since), valueMessage(last.output, last.value ?? null, last));
          }
          for (const entry of entries) {
            if ("output" in entry) messages.push(valueMessage(entry.output, entry.change, entry));
            else messages.push({ op: "emit", address: addressOfOutput(id, entry.event), data: entry.data, ts: timeOf(entry) });
          }
        }
        // Also after the changes, since something else than the values can be different.
        messages.push({ op: "set", address: id, data: object });
      }
      first = undefined;
      kept = [];
      lost = new Map();
      return messages;
    },
  };
}
