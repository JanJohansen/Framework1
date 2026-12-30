import { person, type Column, type TeamMember, type TeamPlan } from "./own-types.ts";

/* What the plugin server and the page both do with the plan of a team. */

export const columnTypes = ["describe", "queue", "work", "approve", "done"] as const;

/** What the page shows for each place, by its key: the name of its agent definition, with a number when several places have the same one. */
export function placeNames({ places }: TeamPlan, nameOf: (definition: string) => string | undefined): ReadonlyMap<string, string> {
  return new Map(
    places.map(({ key, definition }) => {
      const same = places.filter((place) => place.definition === definition);
      const name = nameOf(definition) ?? key;
      return [key, same.length > 1 ? `${name} ${same.findIndex((place) => place.key === key) + 1}` : name];
    }),
  );
}

/** Why a team could not go on with its tasks if it had this plan, in words. Without any, the plan can be used. */
export function problemsIn(plan: TeamPlan, nameOf: (definition: string) => string | undefined): string[] {
  const { places, lines, columns } = plan;
  const names = placeNames(plan, nameOf);
  const problems: string[] = [];
  const say = (isWrong: boolean, text: string) => void (isWrong && problems.push(text));
  for (const { key, definition } of places) say(nameOf(definition) === undefined, `${names.get(key)} has no agent definition that exists`);
  const lead = lines.find(({ from }) => from === person)?.to;
  say(lead === undefined, "Draw a line from you to the agent that gets your user requests");

  const work = columns.filter(({ type }) => type === "work");
  for (const column of work) say(!column.places?.length, `Nobody works in the column “${column.name}”`);
  say(work.length === 0, "The board needs a column that somebody works in");
  for (const { name, key } of columns) say(!name.trim(), `The column ${key} has no name`);
  const types = columns.map(({ type }) => type);
  say(types.at(-1) !== "done" || types.filter((type) => type === "done").length !== 1, "The board ends with the only column for what is done");
  say(types.lastIndexOf("describe") > 0, "The column where tasks are described is the first one");
  say(types.includes("approve") && types.indexOf("approve") < types.lastIndexOf("work"), "Approving comes after all work");

  // Whoever refines a user request gives the tasks to these.
  const first = work[0]?.places ?? [];
  if (lead !== undefined && !first.includes(lead)) {
    for (const key of first) say(!lines.some(({ from, to }) => from === lead && to === key), `${names.get(lead) ?? lead} gets your user requests, and has no line to ${names.get(key) ?? key}, who works in the first column`);
  }
  return problems;
}

/** Whether a team would work in the same way with both. Where the agents are drawn does not matter. */
export function isSamePlan(first: TeamPlan, second: TeamPlan): boolean {
  const essence = ({ places, lines, columns }: TeamPlan) => JSON.stringify([
    places.map(({ key, definition }) => `${key} ${definition}`).sort(),
    lines.map(({ from, to }) => `${from} ${to}`).sort(),
    columns.map(({ key, name, type, places }) => [key, name, type, [...(places ?? [])].sort()]),
  ]);
  return essence(first) === essence(second);
}

/** A plan as it was saved until 2026-12-30, when a place could have several agents and a column had one place. */
interface EarlierPlan {
  readonly places: readonly { readonly key: string; readonly definition: string; readonly count?: number }[];
  readonly lines: TeamPlan["lines"];
  readonly columns: readonly (Column & { readonly place?: string })[];
}

/** Reads a plan that was saved at any time. The agents of an earlier one get places of their own, and `membersIn` gives them to those who were there. */
export function presentPlan(saved: unknown): { readonly plan: TeamPlan; membersIn(members: readonly TeamMember[]): TeamMember[] } {
  const { places, lines, columns, ...others } = saved as EarlierPlan;
  if (!places.some(({ count }) => count !== undefined)) return { plan: saved as TeamPlan, membersIn: (members) => [...members] };
  const taken = new Set(places.map(({ key }) => key));
  const keys = new Map<string, readonly string[]>([[person, [person]]]);
  for (const { key, count = 1 } of places) {
    const own = [key];
    while (own.length < count) own.push(freeKey(key, taken));
    keys.set(key, own);
  }
  return {
    plan: {
      ...others,
      places: places.flatMap(({ key, definition }) => keys.get(key)!.map((each) => ({ key: each, definition }))),
      // Only one of them gets user requests.
      lines: lines.flatMap(({ from, to }) => keys.get(from)!.flatMap((first) => (from === person ? keys.get(to)!.slice(0, 1) : keys.get(to)!).map((second) => ({ from: first, to: second })))),
      columns: columns.map(({ place, ...column }) => ({ ...column, ...(place !== undefined && { places: keys.get(place)! }) })),
    },
    membersIn: (members) => members.map(({ id, place }, index) => ({ id, place: keys.get(place)?.[members.slice(0, index).filter((each) => each.place === place).length] ?? place })),
  };
}

/** The key with the first number that is free, such as `developer-2`, which is then taken. */
export function freeKey(key: string, taken: Set<string>): string {
  const stem = key.replace(/-\d+$/, "");
  if (!taken.has(stem)) return taken.add(stem), stem;
  let number = 2;
  while (taken.has(`${stem}-${number}`)) number++;
  taken.add(`${stem}-${number}`);
  return `${stem}-${number}`;
}
