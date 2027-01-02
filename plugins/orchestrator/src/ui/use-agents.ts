import { computed, ref, type ComputedRef } from "vue";
import { useAccessTo, useF1 } from "@f1/sdk/vue";
import type { AgentStatus, Mode } from "@f1/orchestrator-sdk";
import { definitionTypeName, memberTypeName, questionTypeName, type AgentAction, type AnswerChoice, type Definition } from "../types/own-types.ts";

/** An agent as the page shows it: the member with what its harness says about it. */
export interface ShownAgent {
  /** The ID of the member. */
  readonly id: string;
  /** What the address has, such as `member-3`. */
  readonly key: string;
  readonly name: string;
  readonly definition: string;
  readonly folder: string;
  /** The ID of its team. */
  readonly team?: string;
  readonly session?: string;
  /** Why no harness runs it, or why it stopped by itself. */
  readonly problem?: string;
  readonly mode: Mode;
  readonly models: readonly string[];
  readonly allowedCommands: readonly string[];
  /** The ID of the agent of the harness, while there is one. */
  readonly agent?: string;
  /** What it has done with tools of F1, the latest first. */
  readonly actions?: readonly AgentAction[];
  readonly status: AgentStatus;
  readonly doing?: string;
  readonly model?: string;
  readonly contextUsed?: number;
  readonly contextSize?: number;
  readonly tokensUsed?: number;
}

export interface ShownQuestion {
  readonly id: string;
  /** The ID of the member that asks. */
  readonly member: string;
  /** The ID of the task that it is about. */
  readonly task?: string;
  readonly name: string;
  readonly text: string;
  readonly detail?: string;
  readonly choices: readonly AnswerChoice[];
  readonly entry?: string;
  readonly asked: number;
}

export interface ShownDefinition extends Definition {
  readonly id: string;
  readonly key: string;
  readonly name: string;
}

export const statusNames: Record<AgentStatus, string> = { free: "Free", working: "Working", waiting: "Waiting for you", stopped: "Not running" };
export const keyOf = (id: string) => id.slice(id.indexOf("/") + 1);

/** Everything that there is of agents, for a component. */
export interface Agents {
  readonly agents: ComputedRef<readonly ShownAgent[]>;
  readonly definitions: ComputedRef<readonly ShownDefinition[]>;
  /** The oldest first. */
  readonly questions: ComputedRef<readonly ShownQuestion[]>;
}

type Outputs = Record<string, { value?: any } | undefined>;
/** The outputs that have a value, without what is around it. */
export const valuesOf = (outputs: unknown) => Object.fromEntries(Object.entries(outputs as Outputs).flatMap(([name, output]) => (output && "value" in output ? [[name, output.value]] : []))) as Record<string, any>;
export const byNumber = (first: { key: string }, second: { key: string }) => first.key.localeCompare(second.key, "en", { numeric: true });

export function useAgents(): Agents {
  const f1 = useF1();
  const members = f1.subscribe({ type: memberTypeName }, ["outputs"]);
  const running = f1.subscribe({ type: "agent@1", online: true }, ["outputs.status.value", "outputs.problem.value", "outputs.doing.value", "outputs.model.value", "outputs.contextUsed.value", "outputs.contextSize.value", "outputs.tokensUsed.value"]);
  const definitions = f1.subscribe({ type: definitionTypeName }, ["outputs"]);
  const questions = f1.subscribe({ type: questionTypeName, online: true }, ["outputs"]);
  return {
    agents: computed(() =>
      Object.entries(members.data)
        .map(([id, { name, outputs }]) => {
          const kept = valuesOf(outputs);
          const now = running.data[kept.agent];
          const told = now && valuesOf(now.outputs);
          return { ...told, ...kept, status: told?.status ?? "stopped", id, key: keyOf(id), name: name ?? id } as unknown as ShownAgent;
        })
        .sort(byNumber),
    ),
    definitions: computed(() => Object.entries(definitions.data).map(([id, { name, outputs }]) => ({ ...valuesOf(outputs), id, key: keyOf(id), name: name ?? id }) as unknown as ShownDefinition).sort(byNumber)),
    questions: computed(() => Object.entries(questions.data).map(([id, { name, tags, outputs }]) => ({ ...valuesOf(outputs), id, name: name ?? id, member: tags?.member?.[0] ?? "", task: tags?.task?.[0] }) as unknown as ShownQuestion).sort((first, second) => first.asked - second.asked)),
  };
}

/** Whether this browser may control agents. It is `undefined` until that is known. */
export function useMayControl(): ComputedRef<boolean | undefined> {
  const members = useAccessTo(useF1(), "orchestrator/members");
  const isKnown = ref(false);
  members.ready.then(() => (isKnown.value = true));
  return computed(() => (isKnown.value ? members.allows("change") : undefined));
}
