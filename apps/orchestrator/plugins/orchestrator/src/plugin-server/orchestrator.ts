import { defineType, pluginConfiguration, type Client } from "@f1/sdk";
import { followAgents } from "./follow-agents.ts";
import { openLog, type EntriesWanted } from "./log.ts";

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
      arguments: {
        agent: optionalText("The ID of an agent"),
        session: optionalText("One conversation"),
        task: optionalText("The ID of a task"),
        before: optionalNumber("Only those with a lower position, to go back in time"),
        from: optionalNumber("Only those that had not ended at this moment, in milliseconds"),
        to: optionalNumber("Only those that began before this moment, in milliseconds"),
        limit: optionalNumber("How many at most. 200 without it, and never more than 500"),
      },
      result: "json@1",
    },
  },
});

export interface OrchestratorOptions {
  /** The folder for its own files, which F1 gives it. */
  readonly filesFolder: string;
}

/** Starts the plugin server, which owns the log. Finished when it follows the agents. The returned function closes its file. */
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
  const logObject = f1.announce("log", { type: [logType], name: "Log of agents", onCall: { read: (wanted) => log.read(wanted as EntriesWanted) } });
  await followAgents(f1, { log, taskOf: () => undefined, onSaved: (entry) => logObject.emit("entry", entry) });
  return () => {
    clearInterval(removing);
    log.close();
  };
}
