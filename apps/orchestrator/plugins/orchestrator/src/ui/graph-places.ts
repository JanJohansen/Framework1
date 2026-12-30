import { person, type TeamMember, type TeamPlan } from "../types/own-types.ts";

/** Where a node of the graph is, in shares of the room: 0 is at the left or at the top, and 1 at the right or at the bottom. */
export interface NodePlace {
  /** The ID of a member, or `person`. */
  readonly id: string;
  readonly across: number;
  readonly down: number;
}

/** The person is at the left, and then those who get work from them, and so on. Those in the same step are below each other. */
export function placesIn(plan: TeamPlan, members: readonly TeamMember[]): { readonly nodes: readonly NodePlace[]; readonly steps: number; readonly rows: number } {
  const steps: string[][] = [[person]];
  const known = new Set([person]);
  for (;;) {
    const next = [...new Set(plan.lines.filter(({ from, to }) => steps.at(-1)!.includes(from) && !known.has(to)).map(({ to }) => to))];
    if (next.length === 0) break;
    for (const key of next) known.add(key);
    steps.push(next);
  }
  const others = plan.places.map(({ key }) => key).filter((key) => !known.has(key));
  if (others.length > 0) steps.push(others);
  const columns = steps.map((keys) => (keys[0] === person ? [person] : keys.flatMap((key) => members.filter(({ place }) => place === key).map(({ id }) => id))));
  return {
    nodes: columns.flatMap((ids, step) => ids.map((id, row) => ({ id, across: step / Math.max(1, columns.length - 1), down: (row + 0.5) / ids.length }))),
    steps: columns.length,
    rows: Math.max(...columns.map(({ length }) => length)),
  };
}

/** The lines between the members, since a place can have several of them. */
export function linesIn(plan: TeamPlan, members: readonly TeamMember[]): { readonly from: string; readonly to: string }[] {
  const at = (key: string) => (key === person ? [person] : members.filter(({ place }) => place === key).map(({ id }) => id));
  return plan.lines.flatMap(({ from, to }) => at(from).flatMap((first) => at(to).map((second) => ({ from: first, to: second }))));
}
