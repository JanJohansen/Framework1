import { defineType, F1Error, pluginConfiguration, type Client, type LiveObject } from "@f1/sdk";
import { startDefinitions } from "./definitions.ts";
import { followAgents } from "./follow-agents.ts";
import { openLog } from "./log.ts";
import { startMembers, type Members } from "./members.ts";
import { startProjects } from "./projects.ts";
import { startQuestions } from "./questions.ts";
import type { EntriesWanted } from "../types/own-types.ts";

const day = 24 * 60 * 60 * 1000;

const settingsType = defineType({
  name: "orchestrator.settings@1",
  names: { one: "Settings of the agents" },
  description: "What holds for all teams",
  config: {
    keepLogDays: { valueType: { type: "number@1", unit: "days", min: 1 }, default: 30, name: "Keep the log for", description: "Older entries of what agents have done are removed" },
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
  description: "Everything that agents have done",
  outputs: { entry: { portType: "event", valueType: "json@1", name: "Entry", description: "Something has begun or ended, and is saved" } },
  calls: {
    read: {
      name: "Read",
      description: "The latest entries that match, the oldest first, and whether there are earlier ones",
      // They have the code of projects, and whatever commands have written.
      forAdministrators: true,
      arguments: { ...whichEntries, limit: optionalNumber("How many at most. 200 without it, and never more than 500") },
      result: "json@1",
    },
    readBrief: {
      name: "Read without the long texts",
      description: "The same for a time line: when each entry began and ended, and its title",
      forAdministrators: true,
      arguments: { ...whichEntries, limit: optionalNumber("How many at most, and never more than 2000") },
      result: "json@1",
    },
    get: {
      name: "Read one",
      description: "One entry with all about it, and the positions of those before and after it of the same agent",
      forAdministrators: true,
      arguments: { position: { valueType: "number@1" } },
      result: "json@1",
    },
  },
});

export interface OrchestratorOptions {
  /** The folder for its own files, which F1 gives it. */
  readonly filesFolder: string;
}

/** Starts the plugin server, which owns the agent definitions, the projects, the members, the questions and the log. Finished when it follows the agents. The returned function closes its file. */
export async function startOrchestrator(f1: Client, { filesFolder }: OrchestratorOptions): Promise<() => void> {
  const log = openLog(`${filesFolder}/log.sqlite`);
  let keepLogDays: number | undefined;
  /** Not before the setting is known, since it could be longer than usual. */
  const removeOld = () => void (keepLogDays !== undefined && log.removeBefore(Date.now() - keepLogDays * day));

  f1.announce("settings", {
    type: [settingsType, pluginConfiguration],
    name: "Agents",
    onConfig(config) {
      keepLogDays = config.keepLogDays;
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
  let members: Members | undefined;
  const definitions = startDefinitions(f1, { saved, usersOf: (id) => members?.namesWith(id) ?? [], onChanged: (...change) => members?.definitionChanged(...change) });
  startProjects(f1, { saved, usersOf: () => [], onAllowedCommands() {} });
  members = await startMembers(f1, { saved, definitions, questions: startQuestions(f1) });
  const { memberOf } = members;
  await followAgents(f1, { log, belongsTo: (agent, session) => ({ agent: memberOf(agent) ?? agent, session }), onSaved: (entry) => logObject.emit("entry", entry) });
  return () => {
    clearInterval(removing);
    log.close();
  };
}

/** What F1 has kept of the orchestrator's own objects. */
async function savedObjects(f1: Client): Promise<Map<string, LiveObject>> {
  const ids = Object.keys(await f1.get({ owner: f1.name, online: [true, false] }));
  return new Map((await Promise.all(ids.map((id) => f1.get(id) as Promise<LiveObject>))).map((object) => [object.id, object]));
}
