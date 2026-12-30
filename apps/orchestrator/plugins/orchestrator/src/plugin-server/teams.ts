import { defineType, F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { teamTypeName, type TeamMember, type TeamPlan } from "../types/own-types.ts";
import type { Definitions } from "./definitions.ts";
import type { Members } from "./members.ts";
import type { Project, Projects } from "./projects.ts";
import type { TeamDefinitions } from "./team-definitions.ts";

const name = { valueType: { type: "string@1", maxLength: 80 } } as const;
const text = { valueType: { type: "string@1", maxLength: 100_000 } } as const;

const teamType = defineType({
  name: teamTypeName,
  names: { one: "Team", several: "Teams" },
  description: "Agents that work together on a project",
  outputs: {
    definition: { portType: "state", valueType: "string@1", name: "Definition", description: "The ID of the team definition" },
    project: { portType: "state", valueType: "string@1", name: "Project", description: "The ID of the project" },
    members: { portType: "state", valueType: "json@1", name: "Agents", description: "The IDs of its agents, each with its place" },
    paused: { portType: "state", valueType: "boolean@1", name: "Stopped", description: "Nobody in it works before a person lets it go on" },
  },
  calls: {
    request: { name: "Give a user request", description: "It is refined into tasks. Returns its ID", forAdministrators: true, arguments: { text }, result: "string@1" },
    addTask: { name: "Add a task", description: "Returns its ID", forAdministrators: true, arguments: { title: { valueType: { type: "string@1", maxLength: 200 } }, description: text, ready: { valueType: "boolean@1", description: "Its description is finished, so that somebody can begin" } }, result: "string@1" },
    stop: { name: "Stop all", description: "Every agent in it is interrupted, and nobody begins with anything", forAdministrators: true },
    goOn: { name: "Go on", description: "Everybody goes on where they were", forAdministrators: true },
    rename: { name: "Rename", description: "Gives the team another name", forAdministrators: true, arguments: { name } },
    remove: { name: "Remove", description: "Its agents end, and what has been done stays in the log. Only when no task is left that is not done", forAdministrators: true },
  },
});

const makerType = defineType({
  name: "orchestrator.teams@1",
  names: { one: "Maker of teams" },
  description: "Makes teams from their definitions",
  outputs: { made: { portType: "state", valueType: "number@1", name: "Made", description: "How many have ever been made. The number of one that is removed is not used again" } },
  calls: {
    create: {
      name: "Make a team",
      description: "Makes its agents too. Returns its ID",
      forAdministrators: true,
      arguments: { name, definition: { valueType: "string@1", description: "The ID of the team definition" }, project: { valueType: "string@1", description: "The ID of the project" } },
      result: "string@1",
    },
    stopAll: { name: "Stop all teams", description: "Every team is stopped until a person lets it go on, and agents without a team are interrupted", forAdministrators: true },
  },
});

/** What is saved of a team. */
interface Kept {
  readonly name: string;
  readonly definition: string;
  readonly project: string;
  readonly members: readonly TeamMember[];
  readonly paused: boolean;
}

/** One team as it is now, with its plan and its project. Get it with `get` or `of` of `Teams`. */
export interface Team extends Kept {
  readonly id: string;
  readonly plan: TeamPlan;
  /** Its project, and not only the ID. */
  readonly works: Project;
  /** The IDs of the members in a place. */
  at(place: string): string[];
  setPaused(paused: boolean): void;
}

/** What people do with a team, besides making it. */
export interface TeamCalls {
  request(team: Team, text: string): string;
  addTask(team: Team, given: { title: string; description: string; ready: boolean }): string;
  stop(team: Team): void;
  /** Stops every team, and what agents without a team do. */
  stopAll(): void;
  goOn(team: Team): void;
  /** Fails when the team may not be removed yet, and removes what belongs to it. */
  beforeRemove(team: Team): void;
}

/** The teams. Get them with `startTeams`, which announces those from the last time. */
export interface Teams {
  all(): Team[];
  get(id: string): Team | undefined;
  /** The team of a member. */
  of(member: string): Team | undefined;
}

export interface TeamsOptions {
  readonly saved: ReadonlyMap<string, LiveObject>;
  readonly definitions: Definitions;
  readonly teamDefinitions: TeamDefinitions;
  readonly projects: Projects;
  readonly members: Members;
  /** Asked for only when somebody calls, since it needs the teams itself. */
  calls(): TeamCalls;
}

export function startTeams(f1: Client, { saved, definitions, teamDefinitions, projects, members, calls }: TeamsOptions): Teams {
  const teams = new Map<string, Team>();
  const described = ({ name, definition, project, members, paused }: Kept) => ({ name, outputs: { definition: { value: definition }, project: { value: project }, members: { value: members }, paused: { value: paused } } });

  function start(id: string, first: Kept) {
    let kept = first;
    const change = (changes: Partial<Kept>) => {
      kept = { ...kept, ...changes };
      object.patch(described(kept));
    };
    const object = f1.announce(id.slice(f1.name.length + 1), {
      type: [teamType],
      persist: true,
      tags: { project: [kept.project] },
      ...described(kept),
      onCall: {
        request: ({ text }) => calls().request(team, text),
        addTask: (given) => calls().addTask(team, given),
        stop: () => calls().stop(team),
        goOn: () => calls().goOn(team),
        rename: ({ name }) => change({ name: nameFrom(name, "A team") }),
        remove() {
          calls().beforeRemove(team);
          teams.delete(id);
          for (const each of kept.members) members.remove(each.id);
          object.remove();
        },
      },
    });
    const team: Team = {
      id,
      get name() { return kept.name; },
      get definition() { return kept.definition; },
      get project() { return kept.project; },
      get members() { return kept.members; },
      get paused() { return kept.paused; },
      // What a team uses cannot be removed.
      get plan() { return teamDefinitions.get(kept.definition)!.plan; },
      get works() { return projects.get(kept.project)!; },
      at: (place) => kept.members.filter((member) => member.place === place).map((member) => member.id),
      setPaused: (paused) => change({ paused }),
    };
    teams.set(id, team);
  }

  let made = (saved.get(`${f1.name}/teams`)?.outputs.made?.value as number | undefined) ?? 0;
  const maker = f1.announce("teams", {
    type: [makerType],
    name: "Teams",
    persist: true,
    outputs: { made: { value: made } },
    onCall: {
      stopAll: () => calls().stopAll(),
      create({ name, definition, project }) {
        const from = teamDefinitions.get(definition);
        if (!from) throw new F1Error("not-found", "Choose a team definition");
        const works = projects.get(project);
        if (!works) throw new F1Error("not-found", "Choose a project");
        const id = `${f1.name}/team-${++made}`;
        maker.patch({ outputs: { made: { value: made } } });
        const its = from.plan.places.flatMap((place) =>
          Array.from({ length: place.count }, (_, index) => ({
            id: members.make({ name: `${definitions.get(place.definition)!.name}${place.count > 1 ? ` ${index + 1}` : ""}`, definition: place.definition, folder: works.folder, team: id, allowedCommands: works.allowedCommands }),
            place: place.key,
          })),
        );
        start(id, { name: nameFrom(name.trim() || from.name, "A team"), definition, project, members: its, paused: false });
        return id;
      },
    },
  });
  for (const [id, { type, name, outputs }] of saved) {
    if (!type.includes(teamTypeName)) continue;
    const value = <Value>(output: string) => outputs[output]?.value as Value;
    start(id, { name: name ?? id, definition: value("definition"), project: value("project"), members: value("members"), paused: value("paused") });
  }
  return {
    all: () => [...teams.values()],
    get: (id) => teams.get(id),
    of: (member) => [...teams.values()].find(({ members }) => members.some(({ id }) => id === member)),
  };
}
