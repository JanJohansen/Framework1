import { defineType, F1Error, type Client } from "@f1/sdk";
import type { AgentTool, ToolAnswer } from "@f1/orchestrator-sdk";
import { startColleagues } from "./colleagues.ts";
import type { F1Tools } from "./f1-tools.ts";
import type { Members } from "./members.ts";
import type { Questions } from "./questions.ts";
import type { Job } from "./tasks.ts";
import type { Teams } from "./teams.ts";
import { workBefore } from "./texts.ts";
import type { Outcome, Work } from "./work.ts";

const toolsType = defineType({
  name: "orchestrator.agent-tools@1",
  names: { one: "Tools for agents" },
  isSystem: true,
  description: "What agents can ask F1 to do for them",
  calls: {
    offered: {
      name: "Tools that can be chosen",
      description: "The tools of F1 that an agent definition can have now: the common ones and those of the plugins, each with its ID, plugin, title, description and level",
      accessLevel: "change",
      result: { type: "list@1", items: "json@1" },
    },
    use: {
      name: "Use a tool",
      description: "Only the harness of the agent can do it",
      arguments: { agent: { valueType: "string@1", description: "The ID of the agent" }, tool: { valueType: "string@1" }, given: { valueType: "json@1", description: "The arguments" } },
      result: "json@1",
    },
  },
});

const text = (description: string) => ({ type: "string", description });
const reportTool = (isBackPossible: boolean): AgentTool => ({
  name: "report",
  description: "Tells that you are finished with what you were given, or why you cannot go on. Use it once, at the end.",
  parameters: {
    type: "object",
    properties: {
      outcome: { type: "string", enum: ["done", ...(isBackPossible ? ["back"] : []), "stuck"], description: `done: it is finished. ${isBackPossible ? "back: something is wrong with it, and whoever did it must do it again. " : ""}stuck: you cannot go on, and a person must help` },
      result: text("What you have done and how you know that it is right, or what is wrong. Whoever comes next only sees this, and not your conversation"),
    },
    required: ["outcome", "result"],
  },
});
const askPersonTool: AgentTool = {
  name: "ask_person",
  description: "Asks a person something that you cannot find out or decide yourself, and waits for the answer. It can take hours, so ask only when it matters.",
  parameters: { type: "object", properties: { question: text("The question, with all that is needed to answer it. The person has not seen your conversation") }, required: ["question"] },
};

const listTool: AgentTool = { name: "list_colleagues", description: "Tells which colleagues you can ask, what they can do, and whether they are free.", parameters: { type: "object", properties: {} } };
const askTool = (names: readonly string[]): AgentTool => ({
  name: "ask",
  description: "Asks a colleague something and waits for the answer. If the colleague is busy, that can take long, so ask only what you cannot find out yourself.",
  parameters: { type: "object", properties: { colleague: { type: "string", enum: [...names], description: "The name of the colleague" }, question: text("The question, with all that is needed to answer it. The colleague has not seen your conversation") }, required: ["colleague", "question"] },
});
const giveTaskTool: AgentTool = {
  name: "give_task",
  description: "Makes a task. Whoever is free first begins with it, and you do not wait for it.",
  parameters: {
    type: "object",
    properties: {
      title: text("What is to be done, in a few words"),
      description: text("What is to change, where, and what must be fulfilled. Whoever gets it sees only this"),
      after: { type: "array", items: { type: "number" }, description: "The numbers of the tasks that must be done first, such as [3]. Leave it out when it can be done at once" },
    },
    required: ["title", "description"],
  },
};

/** The tools that F1 carries out for agents. Get them with `startAgentTools`. An agent gets only those that it may use, and each use is checked again. */
export interface AgentTools {
  /** Without a job, it is only asked something. */
  toolsFor(member: string, job?: Job): readonly AgentTool[];
  /** What a member must know about its colleagues when it begins with a job. */
  colleaguesText(member: string, job: Job): string;
  /** Whether a colleague is asking it, so that it must not get other work before that. */
  isAsked(member: string): boolean;
  /** Whoever waits for the member to answer a question, the first one if there are several. */
  askerOf(member: string): string | undefined;
  /** Goes on with the questions of agents. Called whenever an agent or a job has changed. */
  review(): void;
}

export interface AgentToolsOptions {
  readonly members: Members;
  readonly questions: Questions;
  readonly teams: Teams;
  readonly f1Tools: F1Tools;
  /** Asked for only when a tool is used, since it needs the tools itself. */
  work(): Work;
}

export function startAgentTools(f1: Client, { members, questions, teams, f1Tools, work }: AgentToolsOptions): AgentTools {
  const colleagues = startColleagues({ teams, members, work, toolsFor: (member) => toolsFor(member) });

  function toolsFor(member: string, job?: Job): readonly AgentTool[] {
    const team = teams.of(member)!;
    const column = job?.type === "task" ? team.plan.columns.find(({ key }) => key === job.kept.column) : undefined;
    const names = colleagues.of(member).map((id) => members.stateOf(id)!.name);
    return [
      ...(job ? [reportTool(column !== undefined && workBefore(team, column) !== undefined)] : []),
      askPersonTool,
      ...(names.length > 0 ? [listTool, askTool(names)] : []),
      ...(job && colleagues.mayGiveTasks(member) ? [giveTaskTool] : []),
    ];
  }

  function giveTask(member: string, given: Record<string, unknown>): string {
    if (!colleagues.mayGiveTasks(member)) throw new F1Error("not-allowed", "You may not give work to others");
    const [title, description] = [required(given, "title"), required(given, "description")];
    const after = given.after === undefined || given.after === null ? [] : Array.isArray(given.after) ? given.after : [given.after];
    // Models also write "Task 3".
    const task = work().giveTask(member, { title, description, after: after.map((each) => Number(/\d+/.exec(String(each))?.[0])) });
    return `${task.label} has been made.${task.kept.waitsFor.length > 0 ? " It waits until the others are done." : ""}`;
  }

  /** The members that wait for a person, with the session in which they asked. */
  const waiting = new Map<string, { key: string; session: string | undefined; answer(answer: ToolAnswer): void }>();
  let asked = 0;

  function stopWaiting(member: string, answer: ToolAnswer) {
    const open = waiting.get(member);
    if (!open) return;
    waiting.delete(member);
    questions.close(open.key);
    open.answer(answer);
  }

  function askPerson(member: string, question: string): Promise<ToolAnswer> {
    stopWaiting(member, { text: "You have asked something else.", failed: true });
    const { name, session } = members.stateOf(member)!;
    const { promise, resolve } = Promise.withResolvers<ToolAnswer>();
    const job = work().jobOf(member);
    const key = `${member.slice(f1.name.length + 1)}-asks-${Date.now().toString(36)}-${++asked}`;
    waiting.set(member, { key, session, answer: resolve });
    questions.open({
      key, member, name: `${name} asks`, text: question, ...(job?.type === "task" && { task: job.id }),
      choices: [{ value: "answer", name: "Answer", hasComment: true, commentLabel: "Your answer" }],
      leadsTo: `#/orchestrator/agents/${member.slice(f1.name.length + 1)}`,
      onAnswer: (_, comment) => stopWaiting(member, { text: comment ?? "The person had nothing to say about it. Decide it yourself." }),
    });
    return promise;
  }

  const required = (given: Record<string, unknown>, name: string): string => {
    const value = given[name];
    if (typeof value !== "string" || !value.trim()) throw new F1Error("invalid", `The argument ${name} is missing`);
    return value.trim();
  };

  async function use(member: string, tool: string, given: Record<string, unknown>): Promise<ToolAnswer> {
    if (tool === "ask_person") return askPerson(member, required(given, "question"));
    if (tool === "list_colleagues") return { text: colleagues.list(member) };
    if (tool === "ask") return colleagues.ask(member, required(given, "colleague"), required(given, "question"));
    if (tool === "give_task") return { text: giveTask(member, given) };
    if (tool === "report") {
      const outcome = required(given, "outcome") as Outcome;
      if (!["done", "back", "stuck"].includes(outcome)) throw new F1Error("invalid", "The outcome must be done, back or stuck");
      return { text: await work().report(member, outcome, required(given, "result")) };
    }
    const answer = await f1Tools.use(members.stateOf(member)!.definitionId, tool, given, (action) => members.noteAction(member, action));
    if (answer) return answer;
    throw new F1Error("not-found", `You have no tool ${tool}`);
  }

  f1.announce("agent-tools", {
    type: [toolsType],
    name: "Tools for agents",
    onCall: {
      offered: async () => [...(await f1Tools.offered())],
      async use({ agent, tool, given }, { from }) {
        const member = members.memberOf(agent);
        // Otherwise anybody could report for an agent, or give work in its name.
        if (from === undefined || !agent.startsWith(`${from}/agent/`) || member === undefined) throw new F1Error("not-allowed", "Only the harness of an agent uses tools for it");
        try {
          return await use(member, tool, (given ?? {}) as Record<string, unknown>);
        } catch (error) {
          // It is for the model, which can do something about it.
          return { text: (error as Error).message, failed: true } satisfies ToolAnswer;
        }
      },
    },
  });

  return {
    toolsFor,
    colleaguesText: colleagues.textFor,
    isAsked: colleagues.isAsked,
    askerOf: colleagues.askerOf,
    review() {
      colleagues.review();
      for (const [member, { session }] of waiting) {
        const state = members.stateOf(member);
        if (state?.status !== "working" || state.session !== session) stopWaiting(member, { text: "Nobody waits for the answer any more.", failed: true });
      }
    },
  };
}
