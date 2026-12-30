import { defineType, F1Error, type Client } from "@f1/sdk";
import type { AgentTool, ToolAnswer } from "@orchestrator/sdk";
import type { Members } from "./members.ts";
import type { Questions } from "./questions.ts";
import type { Job } from "./tasks.ts";
import type { Outcome, Work } from "./work.ts";

const toolsType = defineType({
  name: "orchestrator.agent-tools@1",
  names: { one: "Tools for agents" },
  description: "What agents can ask F1 to do for them",
  calls: {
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

/** The tools that F1 carries out for agents. Get them with `startAgentTools`. */
export interface AgentTools {
  toolsFor(member: string, job: Job, isBackPossible: boolean): readonly AgentTool[];
  /** Takes back the questions of agents that do not wait any more. Called whenever an agent has changed. */
  review(): void;
}

export interface AgentToolsOptions {
  readonly members: Members;
  readonly questions: Questions;
  /** Asked for only when a tool is used, since it needs the tools itself. */
  work(): Work;
}

export function startAgentTools(f1: Client, { members, questions, work }: AgentToolsOptions): AgentTools {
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
    if (tool === "report") {
      const outcome = required(given, "outcome") as Outcome;
      if (!["done", "back", "stuck"].includes(outcome)) throw new F1Error("invalid", "The outcome must be done, back or stuck");
      return { text: await work().report(member, outcome, required(given, "result")) };
    }
    throw new F1Error("not-found", `There is no tool ${tool}`);
  }

  f1.announce("agent-tools", {
    type: [toolsType],
    name: "Tools for agents",
    onCall: {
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
    toolsFor: (_member, _job, isBackPossible) => [reportTool(isBackPossible), askPersonTool],
    review() {
      for (const [member, { session }] of waiting) {
        const state = members.stateOf(member);
        if (state?.status !== "working" || state.session !== session) stopWaiting(member, { text: "Nobody waits for the answer any more.", failed: true });
      }
    },
  };
}
