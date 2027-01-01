import { defineType, F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { teamTypeName, type TeamMember, type TeamPlan } from "../types/own-types.ts";
import { placeNames, presentPlan } from "../types/team-plan.ts";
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
    plan: { portType: "state", valueType: "json@1", name: "Plan", description: "What it has got from its definition: its places, the lines between them and the columns of its board" },
    members: { portType: "state", valueType: "json@1", name: "Agents", description: "The IDs of its agents, each with its place" },
    paused: { portType: "state", valueType: "boolean@1", name: "Stopped", description: "Nobody in it works before a person lets it go on" },
  },
  calls: {
    request: { name: "Give a user request", description: "It is refined into tasks. Returns its ID", forAdministrators: true, arguments: { text }, result: "string@1" },
    addTask: { name: "Add a task", description: "Returns its ID", forAdministrators: true, arguments: { title: { valueType: { type: "string@1", maxLength: 200 } }, description: text, ready: { valueType: "boolean@1", description: "Its description is finished, so that somebody can begin" } }, result: "string@1" },
    stop: { name: "Stop all", description: "Every agent in it is interrupted, and nobody begins with anything", forAdministrators: true },
    goOn: { name: "Resume", description: "Everybody goes on where they were", forAdministrators: true },
    update: { name: "Update", description: "It gets the plan that its definition has now. Agents whose places are still there stay, and the others end. Only when no task is left that is not done", forAdministrators: true },
    rename: { name: "Rename", description: "Gives the team another name", forAdministrators: true, arguments: { name } },
    remove: { name: "Remove", description: "Its agents end, and what has been done stays in the log. Only when no task is left that is not done", forAdministrators: true },
  },
});

const makerType = defineType({
  name: "orchestrator.teams@1",
  names: { one: "Maker of teams" },
  isSystem: true,
  description: "Makes teams from their definitions",
  outputs: { made: { portType: "state", valueType: "number@1", name: "Created", description: "How many have been created in total. The number of a removed one is not reused" } },
  calls: {
    create: {
      name: "Create a team",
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
  /** What it was made with, or was updated to. A change of its definition does not disturb it. */
  readonly plan: TeamPlan;
  readonly members: readonly TeamMember[];
  readonly paused: boolean;
}

/** One team as it is now, with its project. Get it with `get` or `of` of `Teams`. */
export interface Team extends Kept {
  readonly id: string;
  /** Its project, and not only the ID. */
  readonly works: Project;
  /** The IDs of the members in the places. */
  at(places: readonly string[]): string[];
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
  /** Fails when the team still has something to do, and otherwise calls `change`, which gives it another plan. */
  changePlan(team: Team, change: () => void): void;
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
  const described = ({ name, definition, project, plan, members, paused }: Kept) => ({ name, outputs: { definition: { value: definition }, project: { value: project }, plan: { value: plan }, members: { value: members }, paused: { value: paused } } });

  const definitionOf = ({ places }: TeamPlan, place: string) => places.find(({ key }) => key === place)?.definition;
  /** An agent for each place, in their order. Those in `present` stay, and the others are made. */
  function membersFor(plan: TeamPlan, team: string, { folder, allowedCommands }: Project, present: readonly TeamMember[] = []): TeamMember[] {
    const names = placeNames(plan, (id) => definitions.get(id)?.name);
    return plan.places.map(({ key, definition }) => present.find(({ place }) => place === key) ?? { id: members.make({ name: names.get(key)!, definition, folder, team, allowedCommands }), place: key });
  }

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
        update() {
          const { plan } = teamDefinitions.get(kept.definition)!;
          calls().changePlan(team, () => {
            const stays = ({ place, id }: TeamMember) => plan.places.some(({ key, definition }) => key === place && definition === definitionOf(kept.plan, place) && members.stateOf(id) !== undefined);
            const [staying, leaving] = [kept.members.filter(stays), kept.members.filter((member) => !stays(member))];
            const its = membersFor(plan, id, team.works, staying);
            change({ plan, members: its });
            for (const each of leaving) members.remove(each.id);
          });
        },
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
      get plan() { return kept.plan; },
      // What a team uses cannot be removed.
      get works() { return projects.get(kept.project)!; },
      at: (places) => kept.members.filter(({ place }) => places.includes(place)).map((member) => member.id),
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
        start(id, { name: nameFrom(name.trim() || from.name, "A team"), definition, project, plan: from.plan, members: membersFor(from.plan, id, works), paused: false });
        return id;
      },
    },
  });
  for (const [id, { type, name, outputs }] of saved) {
    if (!type.includes(teamTypeName)) continue;
    const value = <Value>(output: string) => outputs[output]?.value as Value;
    // One from before teams kept their plans has that of its definition.
    const { plan, membersIn } = presentPlan(value("plan") ?? saved.get(value("definition"))!.outputs.plan!.value);
    start(id, { name: name ?? id, definition: value("definition"), project: value("project"), plan, members: membersIn(value("members")), paused: value("paused") });
  }
  return {
    all: () => [...teams.values()],
    get: (id) => teams.get(id),
    of: (member) => [...teams.values()].find(({ members }) => members.some(({ id }) => id === member)),
  };
}
