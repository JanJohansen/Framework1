import { defineType, F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { person, teamDefinitionTypeName, type Column, type TeamPlan } from "../types/own-types.ts";
import type { Definitions } from "./definitions.ts";
import { usualDefinitions, usualPlans } from "./usual-team.ts";

const name = { valueType: { type: "string@1", maxLength: 80 } } as const;
const plan = { valueType: "json@1", name: "Plan", description: "The places with their agent definitions, the lines between them, and the columns of the board" } as const;

const teamDefinitionType = defineType({
  name: teamDefinitionTypeName,
  names: { one: "Team definition", several: "Team definitions" },
  description: "Which agents a team has, who may give work to whom, and the columns of its board",
  outputs: { plan: { portType: "state", ...plan } },
  calls: {
    save: { name: "Save", description: "The plan can only be changed while no team uses it", forAdministrators: true, arguments: { name, plan } },
    remove: { name: "Remove", description: "Only when no team uses it", forAdministrators: true },
  },
});

const makerType = defineType({
  name: "orchestrator.team-definitions@1",
  names: { one: "Maker of team definitions" },
  description: "Makes team definitions",
  outputs: { made: { portType: "state", valueType: "number@1", name: "Made", description: "How many have ever been made. The number of one that is removed is not used again" } },
  calls: {
    create: { name: "Make a team definition", description: "Returns its ID", forAdministrators: true, arguments: { name, plan }, result: "string@1" },
    makeUsual: {
      name: "Make the usual ones",
      description: "Makes a project manager, a developer and a tester, and two team definitions: all of them together, and a single developer. Returns the IDs of the team definitions",
      forAdministrators: true,
      arguments: { harness: { valueType: "string@1", description: "The plugin of the harness type, such as simple-harness" }, models: { valueType: { type: "list@1", items: "string@1" }, description: "In the order in which they are tried" } },
      result: { type: "list@1", items: "string@1" },
    },
  },
});

export interface NamedPlan {
  readonly name: string;
  readonly plan: TeamPlan;
}

/** The team definitions. Get them with `startTeamDefinitions`, which announces those from the last time. */
export interface TeamDefinitions {
  get(id: string): NamedPlan | undefined;
  /** The names of those that have the agent definition in them. */
  namesWith(definition: string): string[];
}

export interface TeamDefinitionsOptions {
  /** The objects from the last time, by their IDs. */
  readonly saved: ReadonlyMap<string, LiveObject>;
  readonly definitions: Definitions;
  /** The names of the teams that use it. */
  usersOf(id: string): readonly string[];
}

export function startTeamDefinitions(f1: Client, { saved, definitions, usersOf }: TeamDefinitionsOptions): TeamDefinitions {
  const all = new Map<string, NamedPlan>();
  const described = ({ name, plan }: NamedPlan) => ({ name, outputs: { plan: { value: plan } } });

  function start(id: string, first: NamedPlan) {
    all.set(id, first);
    const requireUnused = () => {
      const users = usersOf(id);
      if (users.length > 0) throw new F1Error("conflict", `It is used by ${users.join(", ")}`);
    };
    const object = f1.announce(id.slice(f1.name.length + 1), {
      type: [teamDefinitionType],
      persist: true,
      ...described(first),
      onCall: {
        save(given) {
          const now = { name: nameFrom(given.name, "A team definition"), plan: readPlan(given.plan, definitions) };
          if (!Bun.deepEquals(now.plan, all.get(id)!.plan)) requireUnused();
          all.set(id, now);
          object.patch(described(now));
        },
        remove() {
          requireUnused();
          all.delete(id);
          object.remove();
        },
      },
    });
  }

  let made = (saved.get(`${f1.name}/team-definitions`)?.outputs.made?.value as number | undefined) ?? 0;
  function add(given: NamedPlan): string {
    const id = `${f1.name}/team-definition-${++made}`;
    maker.patch({ outputs: { made: { value: made } } });
    start(id, given);
    return id;
  }
  const maker = f1.announce("team-definitions", {
    type: [makerType],
    name: "Team definitions",
    persist: true,
    outputs: { made: { value: made } },
    onCall: {
      create: ({ name, plan }) => add({ name: nameFrom(name, "A team definition"), plan: readPlan(plan, definitions) }),
      makeUsual({ harness, models }) {
        const [manager, developer, tester] = usualDefinitions.map((each) => definitions.make({ ...each, harness, models })) as [string, string, string];
        return usualPlans({ manager, developer, tester }).map(add);
      },
    },
  });
  for (const [id, { type, name, outputs }] of saved) if (type.includes(teamDefinitionTypeName)) start(id, { name: name ?? id, plan: outputs.plan!.value as TeamPlan });
  return {
    get: (id) => all.get(id),
    namesWith: (definition) => [...all.values()].filter(({ plan }) => plan.places.some((place) => place.definition === definition)).map(({ name }) => name),
  };
}

const columnTypes = ["describe", "queue", "work", "approve", "done"];
const isKey = (key: unknown): key is string => typeof key === "string" && /^[a-z0-9][a-z0-9-]*$/.test(key);

/** Checks a plan from outside, so that a team can always go on with its tasks. */
export function readPlan(given: unknown, definitions: Definitions): TeamPlan {
  const { places, lines, columns } = (given ?? {}) as TeamPlan;
  const wrong = (what: string) => new F1Error("invalid", what);
  if (![places, lines, columns].every(Array.isArray)) throw wrong("A plan has places, lines and columns");
  const keys = places.map(({ key }) => key);
  for (const { key, definition, count } of places) {
    if (!isKey(key) || key === person || keys.filter((each) => each === key).length > 1) throw wrong(`The key of a place has only small letters, digits and -, and is used once: ${key}`);
    if (!definitions.get(definition)) throw wrong(`The place ${key} has no agent definition that exists`);
    if (!Number.isInteger(count) || count < 1 || count > 10) throw wrong(`The place ${key} must have between 1 and 10 agents`);
  }
  for (const { from, to } of lines) if (from === to || ![from, to].every((end) => end === person || keys.includes(end))) throw wrong(`A line goes between two different places: ${from}, ${to}`);
  if (lines.filter(({ from }) => from === person).length !== 1) throw wrong("One line begins at the person, and leads to those who get user requests");
  for (const { key, name, type, place } of columns) {
    if (!isKey(key) || columns.filter((each) => each.key === key).length > 1) throw wrong(`The key of a column has only small letters, digits and -, and is used once: ${key}`);
    if (typeof name !== "string" || !name.trim() || !columnTypes.includes(type)) throw wrong(`The column ${key} has no name, or a type that does not exist`);
    if (type === "work" && !keys.includes(place ?? "")) throw wrong(`Nobody works in the column ${name}`);
  }
  const types = columns.map(({ type }: Column) => type);
  if (!types.includes("work") || types.at(-1) !== "done" || types.filter((type) => type === "done").length !== 1) throw wrong("A board has a column that somebody works in, and ends with the only one for what is done");
  if (types.lastIndexOf("describe") > 0 || types.lastIndexOf("approve") > types.length - 2 || types.indexOf("approve") >= 0 && types.indexOf("approve") < types.lastIndexOf("work")) throw wrong("Describing comes first, and approving after all work");
  const lead = lines.find(({ from }) => from === person)!.to;
  const first = columns.find(({ type }) => type === "work")!;
  if (first.place !== lead && !lines.some(({ from, to }) => from === lead && to === first.place)) throw wrong(`${lead} gets user requests, and may not give work to those in the column ${first.name}, where tasks begin`);
  return {
    places: places.map(({ key, definition, count }) => ({ key, definition, count })),
    lines: lines.map(({ from, to }) => ({ from, to })),
    columns: columns.map(({ key, name, type, place }) => ({ key, name: name.trim(), type, ...(type === "work" && { place }) })),
  };
}
