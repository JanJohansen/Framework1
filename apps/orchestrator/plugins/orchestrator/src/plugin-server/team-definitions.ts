import { defineType, F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { person, teamDefinitionTypeName, type DrawnAt, type TeamPlan } from "../types/own-types.ts";
import { columnTypes, presentPlan, problemsIn } from "../types/team-plan.ts";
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
    save: { name: "Save", description: "Teams that were made from it keep the plan that they have", forAdministrators: true, arguments: { name, plan } },
    remove: { name: "Remove", description: "Only when no team uses it", forAdministrators: true },
  },
});

const makerType = defineType({
  name: "orchestrator.team-definitions@1",
  names: { one: "Maker of team definitions" },
  isSystem: true,
  description: "Makes team definitions",
  outputs: { made: { portType: "state", valueType: "number@1", name: "Created", description: "How many have been created in total. The number of a removed one is not reused" } },
  calls: {
    create: { name: "Create a team definition", description: "Returns its ID", forAdministrators: true, arguments: { name, plan }, result: "string@1" },
    makeUsual: {
      name: "Create the default definitions",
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
    const object = f1.announce(id.slice(f1.name.length + 1), {
      type: [teamDefinitionType],
      persist: true,
      ...described(first),
      onCall: {
        save(given) {
          const now = { name: nameFrom(given.name, "A team definition"), plan: readPlan(given.plan, definitions) };
          all.set(id, now);
          object.patch(described(now));
        },
        remove() {
          const users = usersOf(id);
          if (users.length > 0) throw new F1Error("conflict", `It is used by ${users.join(", ")}`);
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
  for (const [id, { type, name, outputs }] of saved) if (type.includes(teamDefinitionTypeName)) start(id, { name: name ?? id, plan: presentPlan(outputs.plan!.value).plan });
  return {
    get: (id) => all.get(id),
    namesWith: (definition) => [...all.values()].filter(({ plan }) => plan.places.some((place) => place.definition === definition)).map(({ name }) => name),
  };
}

const isKey = (key: unknown): key is string => typeof key === "string" && /^[a-z0-9][a-z0-9-]*$/.test(key);
const mostAgents = 30;

/** Checks a plan from outside, so that a team can always go on with its tasks. */
export function readPlan(given: unknown, definitions: Definitions): TeamPlan {
  const { places, lines, columns, personAt } = (given ?? {}) as TeamPlan;
  const wrong = (what: string) => new F1Error("invalid", what);
  if (![places, lines, columns].every(Array.isArray)) throw wrong("A plan has places, lines and columns");
  if (places.length > mostAgents) throw wrong(`A team can have at most ${mostAgents} agents`);
  const keys = places.map(({ key }) => key);
  for (const key of keys) if (!isKey(key) || key === person || keys.filter((each) => each === key).length > 1) throw wrong(`The key of a place has only small letters, digits and -, and is used once: ${key}`);
  for (const { from, to } of lines) if (from === to || ![from, to].every((end) => end === person || keys.includes(end))) throw wrong(`A line goes between two different places: ${from}, ${to}`);
  if (lines.filter(({ from }) => from === person).length > 1) throw wrong("Only one line begins at the person");
  for (const { key, name, type, places } of columns) {
    if (!isKey(key) || columns.filter((each) => each.key === key).length > 1) throw wrong(`The key of a column has only small letters, digits and -, and is used once: ${key}`);
    if (typeof name !== "string" || !columnTypes.includes(type)) throw wrong(`The column ${key} has no name, or a type that does not exist`);
    if (places !== undefined && !(Array.isArray(places) && places.every((place) => keys.includes(place)))) throw wrong(`The column ${name} has an agent that is not in the team`);
  }
  const [problem] = problemsIn({ places, lines, columns }, (id) => (definitions.get(id) ? (definitions.get(id)!.name ?? id) : undefined));
  if (problem !== undefined) throw wrong(problem);
  return {
    places: places.map(({ key, definition, at }) => ({ key, definition, ...placeAt("at", at) })),
    lines: lines.map(({ from, to }) => ({ from, to })),
    columns: columns.map(({ key, name, type, places }) => ({ key, name: name.trim(), type, ...(type === "work" && { places: [...new Set(places)] }) })),
    ...placeAt("personAt", personAt),
  };
}

/** Where something is drawn, if it says so in a way that can be used. */
const placeAt = <Name extends string>(name: Name, at: DrawnAt | undefined) => (Number.isFinite(at?.x) && Number.isFinite(at?.y) ? { [name]: { x: at!.x, y: at!.y } } as { [Key in Name]: DrawnAt } : {});
