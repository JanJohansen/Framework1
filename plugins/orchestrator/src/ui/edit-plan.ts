import { grid, onGrid } from "@f1/sdk/vue";
import { person, type Column, type ColumnType, type DrawnAt, type Line, type Place, type TeamPlan } from "../types/own-types.ts";
import { freeKey } from "../types/team-plan.ts";
import { placesIn } from "./graph-places.ts";

/* What a user does to the plan of a team in its editor. Each function returns a new plan and leaves the old one as it is, which is what makes undo simple. */

/** What a new team begins with. */
export const emptyPlan: TeamPlan = {
  places: [],
  lines: [],
  columns: [{ key: "pending", name: "Pending", type: "describe" }, { key: "ready", name: "Ready", type: "queue" }, { key: "for-approval", name: "For approval", type: "approve" }, { key: "done", name: "Done", type: "done" }],
  personAt: { x: 0, y: 0 },
};

/** Between the agents when they are arranged, from corner to corner. */
const [across, down] = [300, 120];

/** Puts all agents where the graph of a team has them: each to the right of those who give it work. */
export function arranged(plan: TeamPlan): TeamPlan {
  const { nodes, steps, rows } = placesIn(plan, plan.places.map(({ key }) => ({ id: key, place: key })));
  const at = new Map(nodes.map((node): [string, DrawnAt] => [node.id, { x: Math.round(node.across * Math.max(1, steps - 1)) * across, y: onGrid((node.down * rows - 0.5) * down) }]));
  return { ...plan, personAt: at.get(person)!, places: plan.places.map((place) => ({ ...place, at: at.get(place.key)! })) };
}

/** Gives those that nobody has placed a place of their own. */
export function withPlaces(plan: TeamPlan): TeamPlan {
  if (plan.personAt && plan.places.every(({ at }) => at)) return plan;
  const all = arranged(plan);
  return { ...all, personAt: plan.personAt ?? all.personAt!, places: all.places.map((place, index) => ({ ...place, at: plan.places[index]!.at ?? place.at! })) };
}

const moved = ({ x, y }: DrawnAt, right: number, below: number): DrawnAt => ({ x: onGrid(x + right), y: onGrid(y + below) });

/** `keys` can have the person in it. */
export const moveAgents = (plan: TeamPlan, keys: ReadonlySet<string>, right: number, below: number): TeamPlan => ({
  ...plan,
  ...(keys.has(person) && { personAt: moved(plan.personAt!, right, below) }),
  places: plan.places.map((place) => (keys.has(place.key) ? { ...place, at: moved(place.at!, right, below) } : place)),
});

/** The key that a line is selected by. */
export const lineKey = ({ from, to }: Line): string => `${from}>${to}`;

const keysIn = ({ places }: TeamPlan) => new Set([person, ...places.map(({ key }) => key)]);
/** A key that is made from a name, such as `software-developer`. */
const keyFrom = (name: string, taken: Set<string>, otherwise: string) => freeKey(name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || otherwise, taken);

export function addAgent(plan: TeamPlan, definition: string, name: string, at: DrawnAt): { plan: TeamPlan; key: string } {
  const key = keyFrom(name, keysIn(plan), "agent");
  return { plan: { ...plan, places: [...plan.places, { key, definition, at: moved(at, 0, 0) }] }, key };
}

/** The copies have the same lines and columns, `distance` away. Only one agent gets user requests, so that line is not copied. */
export function copyAgents(plan: TeamPlan, keys: ReadonlySet<string>, distance: number): { plan: TeamPlan; keys: string[] } {
  const taken = keysIn(plan);
  const copies = new Map(plan.places.filter(({ key }) => keys.has(key)).map((place): [string, Place] => [place.key, { ...place, key: freeKey(place.key, taken), at: moved(place.at!, distance, distance) }]));
  const copyOf = (key: string) => copies.get(key)?.key;
  const lines = plan.lines.filter(({ from, to }) => from !== person && (copies.has(from) || copies.has(to))).map(({ from, to }) => ({ from: copyOf(from) ?? from, to: copyOf(to) ?? to }));
  return {
    plan: {
      ...plan,
      places: [...plan.places, ...copies.values()],
      lines: [...plan.lines, ...lines],
      columns: plan.columns.map((column) => (column.places ? { ...column, places: [...column.places, ...column.places.flatMap((key) => copyOf(key) ?? [])] } : column)),
    },
    keys: [...copies.values()].map(({ key }) => key),
  };
}

/** Removes agents and lines, by their keys. The person is always there. */
export function removeParts(plan: TeamPlan, keys: ReadonlySet<string>): TeamPlan {
  const gone = (key: string) => key !== person && keys.has(key);
  return {
    ...plan,
    places: plan.places.filter(({ key }) => !gone(key)),
    lines: plan.lines.filter((line) => !keys.has(lineKey(line)) && !gone(line.from) && !gone(line.to)),
    columns: plan.columns.map((column) => (column.places ? { ...column, places: column.places.filter((key) => !gone(key)) } : column)),
  };
}

export function whyNoLine({ lines }: TeamPlan, from: string, to: string): string | undefined {
  if (from === to) return "An agent cannot give work to itself";
  return lines.some((line) => line.from === from && line.to === to) ? "There is a line already" : undefined;
}

export const link = (plan: TeamPlan, from: string, to: string): TeamPlan => ({ ...plan, lines: [...plan.lines.filter((line) => from !== person || line.from !== person), { from, to }] });

const withColumns = (plan: TeamPlan, columns: readonly Column[]): TeamPlan => ({ ...plan, columns });

/** Puts a column where one of its type belongs: after the others like it, and work before what is approved. */
export function addColumn(plan: TeamPlan, type: ColumnType, name: string, places: readonly string[] = []): TeamPlan {
  const { columns } = plan;
  const order: readonly ColumnType[] = ["describe", "queue", "work", "approve", "done"];
  const index = type === "describe" ? 0 : columns.findLastIndex((each) => order.indexOf(each.type) <= order.indexOf(type)) + 1;
  const column: Column = { key: keyFrom(name, new Set(columns.map(({ key }) => key)), "column"), name, type, ...(type === "work" && { places }) };
  return withColumns(plan, columns.toSpliced(index, 0, column));
}
export const giveColumn = (plan: TeamPlan, agent: string, name: string): TeamPlan => addColumn(plan, "work", name, [agent]);

export const removeColumn = (plan: TeamPlan, key: string): TeamPlan => withColumns(plan, plan.columns.filter((column) => column.key !== key));

/** One step to the left or to the right. What is done stays at the end. */
export function moveColumn(plan: TeamPlan, key: string, step: -1 | 1): TeamPlan {
  const index = plan.columns.findIndex((column) => column.key === key);
  const other = plan.columns[index + step];
  if (!other || other.type === "done" || plan.columns[index]!.type === "done") return plan;
  return withColumns(plan, plan.columns.toSpliced(index, 1).toSpliced(index + step, 0, plan.columns[index]!));
}

export const renameColumn = (plan: TeamPlan, key: string, name: string): TeamPlan => withColumns(plan, plan.columns.map((column) => (column.key === key ? { ...column, name } : column)));

/** As it is saved: a name can have a space at its end only while somebody writes it. */
export const trimmed = (plan: TeamPlan): TeamPlan => withColumns(plan, plan.columns.map((column) => ({ ...column, name: column.name.trim() })));

/** Whether an agent works in a column. */
export const setWorker = (plan: TeamPlan, key: string, agent: string, works: boolean): TeamPlan =>
  withColumns(plan, plan.columns.map((column) => (column.key === key ? { ...column, places: [...(column.places ?? []).filter((each) => each !== agent), ...(works ? [agent] : [])] } : column)));

/** How far a copy is from what it was made from. */
export const copyDistance = 2 * grid;
