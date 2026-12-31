import { presentFirst, type PortGroup, type PortLine } from "./object-details.ts";
import type { CallPanel, InputRow } from "./port-controls.ts";

/** One row in the table of the selected object: an input, an output, both when they have the same name, or a call. An event is an output. */
export interface PortRow {
  /** Tells it from the other rows. */
  readonly key: string;
  readonly label: string;
  readonly description?: string;
  readonly group?: PortGroup;
  /** Whether the object has any of it right now. */
  readonly isPresent: boolean;
  readonly input?: InputRow;
  readonly output?: PortLine;
  readonly call?: CallPanel;
}

/** The ports of an object, as `useShownObject` has them. */
export interface PortLists {
  readonly inputs: readonly InputRow[];
  readonly outputs: readonly PortLine[];
  readonly calls: readonly CallPanel[];
  readonly events: readonly PortLine[];
}

/**
 * The rows, in the order that the object describes its ports in: first the values, then the calls and the events. An input that shares no row
 * comes after the one that it follows among the inputs.
 */
export function rowsOf({ inputs, outputs, calls, events }: PortLists): PortRow[] {
  const values: PortRow[] = outputs.map((output) => ({ ...about("output", output), output }));
  let place = -1;
  for (const input of inputs) {
    const shared = values.findIndex(({ output }) => output?.name === input.name && output.label === input.label);
    if (shared < 0) values.splice(++place, 0, { ...about("input", input), input });
    else {
      const { output } = values[shared]!;
      values[shared] = { ...about("both", input), description: input.description ?? output!.description, isPresent: input.isPresent || output!.isPresent, input, output };
      place = shared;
    }
  }
  return presentFirst([...values, ...calls.map((call) => ({ ...about("call", call), call })), ...events.map((output) => ({ ...about("output", output), output }))]);
}

/** The rows under their headings: what one can do with the object, what it only tells, what is seldom changed, and how well it is reached, which is last. A group without rows is left out. */
export function groupsOf(rows: readonly PortRow[]): { title: string; rows: PortRow[] }[] {
  const canBeUsed = ({ input, call }: PortRow) => input !== undefined || call !== undefined;
  return [
    { title: "Control", rows: rows.filter((row) => row.group === undefined && canBeUsed(row)) },
    { title: "Readings", rows: rows.filter((row) => row.group === undefined && !canBeUsed(row)) },
    { title: "Settings", rows: rows.filter(({ group }) => group === "setting") },
    { title: "Connection", rows: rows.filter(({ group }) => group === "connection") },
  ].filter((group) => group.rows.length > 0);
}

const about = (what: string, { name, label, description, group, isPresent }: Pick<PortLine, "name" | "label" | "description" | "group" | "isPresent">) => ({ key: `${what} ${name}`, label, description, ...(group !== undefined && { group }), isPresent });
