import { defineType } from "@f1/sdk";

/*
 * The shared type of harnesses. A harness plugin has one object for its harness type, and makes two for each agent: the harness instance and the agent instance.
 * It announces them with `serveHarness`, so a plugin never has to do it itself.
 */

/** The plugin that owns teams, tasks and questions. Only it may control a harness, since whoever does can let commands run on the computer. */
export const orchestratorName = "orchestrator";
/** The object of the orchestrator that carries out the tools of F1 for agents, with its call `use`. */
export const toolsObject = `${orchestratorName}/agent-tools`;

export const modes = [
  { value: "Plan", description: "Explores and presents a plan, and edits nothing" },
  { value: "Manual", description: "Asks before edits and commands" },
  { value: "Accept edits", description: "Edits files of the project without asking, and asks before commands" },
] as const;
const mode = { type: "enum@1", choices: modes } as const;
const texts = { type: "list@1", items: "string@1" } as const;
export const statuses = [
  { value: "free", name: "Free", description: "It can be given work" },
  { value: "working", name: "Working" },
  { value: "waiting", name: "Waiting", description: "It has asked something, and goes on when somebody has answered" },
  { value: "stopped", name: "Stopped", description: "Its program does not run" },
] as const;
export type AgentStatus = (typeof statuses)[number]["value"];

export const harnessType = defineType({
  name: "harness-type@1",
  names: { one: "Harness type", several: "Harness types" },
  description: "A program that can run agents",
  outputs: {
    usable: { portType: "state", valueType: "boolean@1", name: "Can be used", description: "Whether agents can be made with it now" },
    problem: { portType: "state", valueType: "string@1", name: "Problem", description: "Why it cannot be used. Missing when it can" },
    models: { portType: "state", valueType: texts, name: "Models", description: "Those that it can use now, the one that is loaded first" },
    abilities: { portType: "state", valueType: "json@1", name: "Abilities", description: "What it does beyond what every harness does" },
  },
  calls: {
    create: {
      name: "Create an agent",
      description: "Starts a harness instance with an agent in it, and returns the ID of the agent. Only the orchestrator can do it",
      arguments: {
        key: { valueType: "string@1", description: "What the IDs end with, such as developer-1" },
        name: { valueType: "string@1", description: "What people call the agent" },
        models: { valueType: texts, description: "The first that can be used is used" },
        mode: { valueType: mode },
      },
      result: "string@1",
    },
    look: { name: "Look again", description: "Asks again which models there are" },
  },
});

export const harness = defineType({
  name: "harness@1",
  names: { one: "Harness instance", several: "Harness instances" },
  description: "A harness that runs, with one agent in it",
  outputs: {
    running: { portType: "state", valueType: "boolean@1", name: "Running", description: "Whether its program runs" },
    problem: { portType: "state", valueType: "string@1", name: "Problem", description: "Why its program has stopped. Missing when nothing is wrong" },
    processId: { portType: "state", valueType: "number@1", name: "Process ID", description: "What the operating system calls its program", group: "setting" },
  },
  calls: {
    restart: { name: "Restart", description: "Only the orchestrator can do it. The session of the agent is lost" },
    end: { name: "End", description: "Only the orchestrator can do it. The agent is gone too" },
  },
});

export const agent = defineType({
  name: "agent@1",
  names: { one: "Agent in a harness", several: "Agents in harnesses" },
  description: "What a harness runs for an agent. It is another one when the agent gets another harness, so link to the agent itself",
  outputs: {
    status: { portType: "state", valueType: { type: "enum@1", choices: statuses }, name: "Status", description: "Whether it can be given work" },
    problem: { portType: "state", valueType: "string@1", name: "Problem", description: "Why it stopped by itself, such as that no model answers. Missing when nothing is wrong" },
    doing: { portType: "state", valueType: "string@1", name: "Doing", description: "What it did last" },
    mode: { portType: "state", valueType: mode, name: "Permission mode", description: "What it does without asking" },
    model: { portType: "state", valueType: "string@1", name: "Model", description: "The one that it used last" },
    session: { portType: "state", valueType: "string@1", name: "Session", description: "Its present conversation. Missing until it has been given something" },
    allowedCommands: { portType: "state", valueType: texts, name: "Allowed commands", description: "Those that it runs without asking" },
    contextUsed: { portType: "state", valueType: "number@1", name: "Context used", description: "How many tokens its conversation has. Missing when the harness does not tell" },
    contextSize: { portType: "state", valueType: "number@1", name: "Context size", description: "How many tokens there is room for" },
    tokensUsed: { portType: "state", valueType: "number@1", name: "Tokens used", description: "In and out together, in its present session" },
    question: { portType: "state", valueType: "json@1", name: "Question", description: "What it waits for an answer to, with the ID of its entry. Missing when it does not wait" },
    entry: { portType: "event", valueType: "json@1", name: "Entry", description: "Something has begun or ended in its session" },
    writing: { portType: "event", valueType: "json@1", name: "Writing", description: "What the model has written so far of an answer" },
  },
  // They are only for the orchestrator, which checks who asks and keeps the limits.
  calls: {
    startSession: {
      name: "Start a session",
      description: "Forgets the conversation before, and gives it something to do",
      arguments: { start: { valueType: "json@1", description: "The session, folder, instructions, text, allowedCommands, tools and mostRequests" } },
    },
    send: { name: "Send", description: "Tells it something, also while it works", arguments: { text: { valueType: "string@1" }, from: { valueType: "string@1", optional: true } } },
    interrupt: { name: "Interrupt", description: "It stops what it does, and keeps its conversation" },
    stop: { name: "Stop", description: "It stops, and its session is over" },
    setMode: { name: "Set the permission mode", description: "It holds at once, also while the agent works", arguments: { mode: { valueType: mode } } },
    setModels: { name: "Set the models", description: "In the order in which they are tried", arguments: { models: { valueType: texts } } },
    setAllowedCommands: { name: "Set the allowed commands", description: "Replaces all that it runs without asking", arguments: { commands: { valueType: texts } } },
    answer: {
      name: "Answer",
      description: "Answers the question that it waits for",
      arguments: { question: { valueType: "string@1", description: "The ID of the entry" }, choice: { valueType: { type: "enum@1", choices: [{ value: "yes" }, { value: "always" }, { value: "no" }] } }, comment: { valueType: "string@1", optional: true } },
    },
    entriesAfter: {
      name: "Entries after a number",
      description: "The entries of the present session that began or ended after the entry with this number",
      arguments: { number: { valueType: "number@1" } },
      result: "json@1",
    },
  },
});
