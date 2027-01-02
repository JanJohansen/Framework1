import { join } from "node:path";
import { defineType, F1Error, pluginConfiguration, type Client, type LiveObject } from "@f1/sdk";
import { endCommands } from "@f1/orchestrator-sdk/commands";
import { startAgentTools } from "./agent-tools.ts";
import { startDefinitions } from "./definitions.ts";
import { startF1Tools, type F1Tools } from "./f1-tools.ts";
import { openLog } from "./log.ts";
import { startMembers, type Members } from "./members.ts";
import { startProjects } from "./projects.ts";
import { startQuestions } from "./questions.ts";
import { startJobs } from "./tasks.ts";
import { saveEntries } from "./save-entries.ts";
import { startTeamDefinitions } from "./team-definitions.ts";
import { startTeams, type Team, type Teams } from "./teams.ts";
import { startUsage } from "./usage.ts";
import { startWork, type Limits, type Work } from "./work.ts";
import type { EntriesWanted } from "../types/own-types.ts";

const day = 24 * 60 * 60 * 1000;

const settingsType = defineType({
  name: "orchestrator.settings@1",
  names: { one: "Settings of the agents" },
  isSystem: true,
  description: "What holds for all teams",
  config: {
    keepLogDays: { valueType: { type: "number@1", unit: "days", min: 1, step: 1 }, default: 30, name: "Keep the log for", description: "Older entries of what agents have done are removed" },
    agentsAtOnce: { valueType: { type: "number@1", min: 1, max: 20, step: 1 }, default: 4, name: "Agents at once", description: "Never more than this work at the same time, in all teams together and with those that have no team. The others wait for their turn" },
    tokensPerTask: { valueType: { type: "number@1", min: 1000, step: 1 }, default: 1_000_000, name: "Tokens for a task", description: "In and out together. A task that has used so many stops and asks" },
    tokensPerDay: { valueType: { type: "number@1", min: 1000, step: 1 }, default: 20_000_000, name: "Tokens for a day", description: "In and out together, for all teams. When they are used, all teams stop" },
    requestsPerMessage: { valueType: { type: "number@1", min: 1, step: 1 }, default: 40, name: "Requests for a message", description: "An agent that has asked its model so many times without being finished stops and asks. A change holds from its next conversation" },
  },
});

const optionalText = (description: string) => ({ valueType: "string@1", optional: true, description }) as const;
const optionalNumber = (description: string) => ({ valueType: "number@1", optional: true, description }) as const;

const whichEntries = {
  agent: optionalText("The ID of an agent"),
  session: optionalText("One conversation"),
  task: optionalText("The ID of a task"),
  types: { valueType: { type: "list@1", items: { type: "enum@1", choices: [{ value: "message" }, { value: "request" }, { value: "tool" }, { value: "question" }] } }, optional: true, description: "Only entries of these types" },
  before: optionalNumber("Only those with a lower position, to go back in time"),
  from: optionalNumber("Only those that had not ended at this moment, in milliseconds"),
  to: optionalNumber("Only those that began before this moment, in milliseconds"),
} as const;

const logType = defineType({
  name: "orchestrator.log@1",
  names: { one: "Log of agents" },
  isSystem: true,
  description: "Everything that agents have done",
  outputs: { entry: { portType: "event", valueType: "json@1", name: "Entry", description: "Something has begun or ended, and is saved" } },
  calls: {
    read: {
      name: "Read",
      description: "The latest entries that match, the oldest first, and whether there are earlier ones",
      // They have the code of projects, and whatever commands have written.
      accessLevel: "change",
      arguments: { ...whichEntries, limit: optionalNumber("How many at most. 200 without it, and never more than 500") },
      result: "json@1",
    },
    readBrief: {
      name: "Read without the long texts",
      description: "The same for a time line: when each entry began and ended, and its title",
      accessLevel: "change",
      arguments: { ...whichEntries, limit: optionalNumber("How many at most, and never more than 2000") },
      result: "json@1",
    },
    get: {
      name: "Read one",
      description: "One entry with all about it, and the positions of those before and after it of the same agent",
      accessLevel: "change",
      arguments: { position: { valueType: "number@1" } },
      result: "json@1",
    },
  },
});

export interface OrchestratorOptions {
  /** The folder for its own files, which F1 gives it. */
  readonly filesFolder: string;
  /** The address of the hub, for the clients of agents that have tools of F1. */
  readonly url: string;
}

/** Starts the plugin server, which owns the definitions, the projects, the teams with their members, the tasks, the questions and the log. Finished when it follows the agents. The returned function closes its file. */
export async function startOrchestrator(f1: Client, { filesFolder, url }: OrchestratorOptions): Promise<() => void> {
  const log = openLog(`${filesFolder}/log.sqlite`);
  // What was made last calls what was made first, so some of them are not there yet while the others start.
  let members: Members | undefined;
  let teams: Teams | undefined;
  let work: Work | undefined;
  let f1Tools: F1Tools | undefined;
  let keepLogDays: number | undefined;
  let limits: Limits = { agentsAtOnce: 4, tokensPerTask: 1_000_000, tokensPerDay: 20_000_000, requestsPerMessage: 40 };
  /** Not before the setting is known, since it could be longer than usual. */
  const removeOld = () => void (keepLogDays !== undefined && log.removeBefore(Date.now() - keepLogDays * day));

  f1.announce("settings", {
    type: [settingsType, pluginConfiguration],
    name: "Agents",
    onConfig(config) {
      ({ keepLogDays, ...limits } = config);
      work?.review();
      removeOld();
    },
  });
  const removing = setInterval(removeOld, day / 24);
  const logObject = f1.announce("log", { type: [logType], name: "Log of agents", onCall: {
    read: (wanted) => log.read(wanted as EntriesWanted),
    readBrief: (wanted) => log.readBrief(wanted as EntriesWanted),
    get({ position }) {
      const found = log.get(position);
      if (!found) throw new F1Error("not-found", "This entry is not in the log any more");
      return found;
    },
  } });
  const saved = await savedObjects(f1);
  const teamsWith = (isIt: (team: Team) => boolean) => (teams?.all() ?? []).filter(isIt);
  const namesOf = (found: readonly Team[]) => found.map(({ name }) => name);
  const definitions = startDefinitions(f1, { saved, usersOf: (id) => [...(members?.namesWith(id) ?? []), ...teamDefinitions.namesWith(id)], onChanged: (...change) => members?.definitionChanged(...change), onReview: () => f1Tools?.review() });
  f1Tools = startF1Tools(f1, { url, definitions });
  const { toolsOf } = f1Tools;
  const teamDefinitions = startTeamDefinitions(f1, { saved, definitions, usersOf: (id) => namesOf(teamsWith(({ definition }) => definition === id)) });
  const projects = startProjects(f1, {
    saved,
    usersOf: (id) => namesOf(teamsWith(({ project }) => project === id)),
    onAllowedCommands({ id, allowedCommands }) {
      for (const team of teamsWith(({ project }) => project === id)) for (const member of team.members) members?.allow(member.id, allowedCommands);
    },
  });
  const questions = startQuestions(f1);
  members = await startMembers(f1, {
    agentsFolder: join(filesFolder, "agents"), saved, definitions, questions, toolsOf,
    onChange: () => work?.review(),
    onAllowed: (member, commands) => teams?.of(member)?.works.setAllowedCommands(commands),
    beforeSend(member) {
      if (teams?.of(member)?.paused) throw new F1Error("conflict", "The team is stopped. Let the team go on first");
      return work!.beforeSend(member);
    },
    mostRequests: () => limits.requestsPerMessage,
    lastNumber: (member, session) => log.lastNumber(member, session),
    onTouch: (member, touch) => work?.touched(member, touch),
  });
  const jobs = startJobs(f1, saved, () => work!.jobCalls);
  teams = startTeams(f1, { saved, definitions, teamDefinitions, projects, members, calls: () => work!.teamCalls });
  work = startWork({
    jobs, teams, members, questions, usage: startUsage(f1, saved), limits: () => limits,
    tools: startAgentTools(f1, { members, questions, teams, f1Tools, work: () => work! }),
  });
  const { taskOf } = work;
  const { memberOf, hasTold } = members;
  await saveEntries(f1, {
    log,
    belongsTo(agent, session) {
      const task = taskOf(session);
      return { agent: memberOf(agent) ?? agent, session, ...(task !== undefined && { task }) };
    },
    onSaved(entry) {
      logObject.emit("entry", entry);
      if (entry.type === "message") hasTold(entry.agent);
    },
  });
  work.review();
  f1Tools.review();
  return () => {
    f1Tools.stop();
    clearInterval(removing);
    void endCommands();
    log.close();
  };
}

/** What F1 has kept of the orchestrator's own objects. */
async function savedObjects(f1: Client): Promise<Map<string, LiveObject>> {
  const ids = Object.keys(await f1.get({ owner: f1.name, online: [true, false] }));
  return new Map((await Promise.all(ids.map((id) => f1.get(id) as Promise<LiveObject>))).map((object) => [object.id, object]));
}
