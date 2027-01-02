import { computed, type ComputedRef } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { requestTypeName, taskTypeName, teamDefinitionTypeName, teamTypeName, type RequestState, type TaskNote, type TeamMember, type TeamPlan } from "../types/own-types.ts";
import { isSamePlan } from "../types/team-plan.ts";
import { byNumber, keyOf, valuesOf, type ShownQuestion } from "./use-agents.ts";

interface Shown {
  readonly id: string;
  /** What the address has, such as `task-3`. */
  readonly key: string;
  readonly name: string;
}
export interface ShownPlan extends Shown {
  readonly plan: TeamPlan;
}
export interface ShownTeam extends Shown {
  readonly definition: string;
  readonly project: string;
  readonly members: readonly TeamMember[];
  readonly paused: boolean;
  readonly plan: TeamPlan;
  /** The plan of its definition is another one now. */
  readonly isBehind: boolean;
}
interface ShownJob extends Shown {
  readonly team: string;
  readonly description: string;
  readonly member?: string;
  readonly session?: string;
  readonly hold?: string;
  /** A person has let it go on, and it waits until fewer agents work. */
  readonly resume?: string;
  readonly result?: string;
  readonly tokensUsed: number;
  readonly created: number;
  readonly finished?: number;
}
export interface ShownTask extends ShownJob {
  readonly request?: string;
  readonly column: string;
  readonly madeBy: string;
  readonly waitsFor: readonly string[];
  readonly notes: readonly TaskNote[];
  readonly returns: number;
  readonly folder?: string;
  readonly branch?: string;
  /** The command that F1 runs in its new folder now. */
  readonly preparing?: string;
}
export interface ShownRequest extends ShownJob {
  readonly state: RequestState;
}

/** All teams with what they work on, for a component. */
export interface TeamsNow {
  readonly teams: ComputedRef<readonly ShownTeam[]>;
  readonly plans: ComputedRef<readonly ShownPlan[]>;
  readonly tasks: ComputedRef<readonly ShownTask[]>;
  readonly requests: ComputedRef<readonly ShownRequest[]>;
}

/** The number of a task or a user request, such as `3`. */
export const numberOf = (key: string) => key.split("-").at(-1)!;
/** Such as `35,128`, or `1.2 million`. */
export const inShort = (tokens: number) => (tokens >= 1_000_000 ? `${(tokens / 1_000_000).toFixed(1)} million` : tokens.toLocaleString("en-GB"));
export const stateNames: Record<RequestState, string> = { waiting: "Waits to be refined", refining: "Is being refined into tasks", working: "Is being worked on", finished: "Finished" };

/** Whether a task is not done. */
export const isOpen = (task: ShownTask, team: ShownTeam) => team.plan.columns.find(({ key }) => key === task.column)?.type !== "done";
/** What waits for a person in a team. */
export const waitingIn = (team: ShownTeam, jobs: readonly { readonly id: string; readonly key: string; readonly team: string }[], questions: readonly ShownQuestion[]) =>
  questions.filter((question) => team.members.some(({ id }) => id === question.member) || jobs.some((job) => job.team === team.id && isAbout(question, job)));
/** Whether a question is about a task or a user request itself, and not only from its agent. */
export const isAbout = (question: ShownQuestion, job: { readonly id: string; readonly key: string }) => question.task === job.id || question.id === `orchestrator/question-${job.key}-stopped`;

export function useTeams(): TeamsNow {
  const f1 = useF1();
  const shown = <Type extends Shown>(type: string) => {
    const found = f1.subscribe({ type }, ["outputs"]);
    return computed(() => Object.entries(found.data).map(([id, { name, outputs }]) => ({ ...valuesOf(outputs), id, key: keyOf(id), name: name ?? id }) as unknown as Type).sort(byNumber));
  };
  const plans = shown<ShownPlan>(teamDefinitionTypeName);
  const teams = shown<ShownTeam>(teamTypeName);
  return {
    plans,
    teams: computed(() => teams.value.map((team) => {
      const now = plans.value.find(({ id }) => id === team.definition)?.plan;
      return { ...team, isBehind: now !== undefined && !isSamePlan(team.plan, now) };
    })),
    tasks: shown<ShownTask>(taskTypeName),
    requests: shown<ShownRequest>(requestTypeName),
  };
}
