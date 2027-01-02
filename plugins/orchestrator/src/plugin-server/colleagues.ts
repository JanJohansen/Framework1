import { existsSync } from "node:fs";
import { F1Error } from "@f1/sdk";
import type { AgentTool, ToolAnswer } from "@f1/orchestrator-sdk";
import { person } from "../types/own-types.ts";
import { newSession, type Members } from "./members.ts";
import type { Job } from "./tasks.ts";
import type { Team, Teams } from "./teams.ts";
import { answerInstructions, askedText } from "./texts.ts";
import type { Work } from "./work.ts";

/**
 * Whom an agent can reach, and the questions that agents ask each other. Get it with `startColleagues`. The lines of the team decide who can reach whom. A question is put into
 * the conversation of the colleague when it has nothing else to do, and what it then says is the answer.
 */
export interface Colleagues {
  /** The IDs of the members that it may ask. */
  of(member: string): string[];
  /** Whether new tasks may come from it. */
  mayGiveTasks(member: string): boolean;
  /** What it must know about its colleagues when it begins with a job. Empty when it has none. */
  textFor(member: string, job?: Job): string;
  /** The same as they are now. */
  list(member: string): string;
  /** Finished when there is an answer, which can take long. */
  ask(member: string, name: string, question: string): Promise<ToolAnswer>;
  /** Whether it is being asked, or is to be, and must not get other work before that. */
  isAsked(member: string): boolean;
  /** The one that the member answers now, or next. That one does nothing before it has the answer. */
  askerOf(member: string): string | undefined;
  /** Asks those that have become free, and gives the answers. Called whenever something has changed. */
  review(): void;
}

export interface ColleaguesOptions {
  readonly teams: Teams;
  readonly members: Members;
  /** Asked for only when it is needed, since it needs the colleagues itself. */
  work(): Work;
  /** The tools for one that has no job and is only asked. */
  toolsFor(member: string): readonly AgentTool[];
}

/** A question from one agent to another. */
interface Asked {
  readonly from: string;
  /** The session in which it was asked. */
  readonly fromSession: string | undefined;
  readonly to: string;
  readonly question: string;
  state: "waiting" | "being sent" | "being answered";
  /** The session in which it is answered, and how far that had come before. */
  session?: string;
  after: number;
  tokensBefore: number;
  answer(answer: ToolAnswer): void;
}

export function startColleagues({ teams, members, work, toolsFor }: ColleaguesOptions): Colleagues {
  /** By the member that asked. An agent waits for one answer at a time. */
  const open = new Map<string, Asked>();
  const nameOf = (member: string) => members.stateOf(member)?.name ?? member;
  const placeOf = (team: Team, member: string) => team.members.find(({ id }) => id === member)!.place;

  function of(member: string): string[] {
    const team = teams.of(member);
    if (!team) return [];
    const own = placeOf(team, member);
    // A line goes one way for work, and both ways for questions.
    const places = new Set(team.plan.lines.flatMap(({ from, to }) => (from === own ? [to] : to === own ? [from] : [])));
    return team.members.filter(({ place }) => place !== person && places.has(place)).map(({ id }) => id);
  }

  const described = (member: string, more = "") => {
    const { name, definition } = members.stateOf(member)!;
    return `- ${name}${definition.role ? `, ${definition.role}` : ""}: ${more}${definition.canDo}`.trim();
  };

  /** Whoever has the job that it is about, when the one that asks is only asked itself. */
  function payerFor(member: string): string {
    const asker = work().jobOf(member) ? undefined : [...open.values()].find(({ to, state }) => to === member && state !== "waiting")?.from;
    return asker === undefined ? member : payerFor(asker);
  }

  function finish(asked: Asked, answer: ToolAnswer) {
    if (open.get(asked.from) !== asked) return;
    open.delete(asked.from);
    if (asked.state === "being answered") {
      const { session, tokensUsed = 0 } = members.stateOf(asked.to) ?? {};
      // The colleague has no job of its own for it.
      if (session === asked.session) work().spend(payerFor(asked.from), tokensUsed - asked.tokensBefore);
    }
    asked.answer(answer);
    work().review();
  }

  async function send(asked: Asked) {
    asked.state = "being sent";
    const { from, to, question } = asked;
    try {
      const { session, sessionFolder, tokensUsed = 0 } = members.stateOf(to)!;
      const text = askedText(nameOf(from), question);
      // The folder of a task that has been merged is gone, and nothing can be looked at in a conversation about it.
      if (session === undefined || sessionFolder === undefined || !existsSync(sessionFolder)) {
        const team = teams.of(to)!;
        const job = work().jobOf(from);
        asked.session = newSession();
        await members.begin(to, { session: asked.session, text: `${nameOf(from)} asks: ${text}`, folder: (job?.type === "task" && job.kept.folder) || team.works.folder, allowedCommands: team.works.allowedCommands, instructions: [answerInstructions, textFor(to)].filter(Boolean).join("\n\n"), tools: toolsFor(to) });
      } else {
        asked.session = session;
        asked.tokensBefore = tokensUsed;
        asked.after = Math.max(0, ...(await members.entriesAfter(to, 0)).map(({ number }) => number));
        await members.tell(to, text, nameOf(from));
      }
      asked.state = "being answered";
      review();
    } catch (error) {
      finish(asked, { text: `${nameOf(to)} could not be asked: ${(error as Error).message}`, failed: true });
    }
  }

  async function giveAnswer(asked: Asked) {
    const entries = await members.entriesAfter(asked.to, asked.after).catch(() => []);
    const said = entries.findLast(({ type, from }) => type === "message" && from === "agent")?.text?.trim();
    const name = nameOf(asked.to);
    finish(asked, said ? { text: `${name} answers: ${said}` } : { text: `${name} stopped without an answer. Decide it yourself, or ask a person if it matters.`, failed: true });
  }

  function review() {
    for (const asked of [...open.values()]) {
      const { from, fromSession, to, state } = asked;
      const asker = members.stateOf(from);
      const colleague = members.stateOf(to);
      if (asker?.status !== "working" || asker.session !== fromSession) {
        if (state === "being answered" && colleague?.status === "working") members.interrupt(to).catch((error: Error) => console.error(`${nameOf(to)} could not be interrupted: ${error.message}`));
        finish(asked, { text: "Nobody waits for the answer any more.", failed: true });
      } else if (state === "being sent" || colleague?.status === "working" || colleague?.status === "waiting") continue;
      else if (state === "being answered") void giveAnswer(asked);
      else if (colleague?.status === "stopped") finish(asked, { text: `The program of ${nameOf(to)} has stopped, so it cannot answer. Decide it yourself, or ask a person if it matters.`, failed: true });
      else if (colleague?.status === "free" && !work().jobOf(to) && !teams.of(to)!.paused && ![...open.values()].some((other) => other.to === to && other.state !== "waiting")) void send(asked);
    }
  }

  const textFor = (member: string, job?: Job): string => {
    const reached = of(member);
    if (reached.length === 0) return "";
    const maker = job?.type === "task" ? job.kept.madeBy : undefined;
    return [
      `You can ask these colleagues with the tool ask:\n${reached.map((each) => described(each)).join("\n")}`,
      ...(maker !== undefined && reached.includes(maker) ? [`${nameOf(maker)} made this task, and can say what is meant.`] : []),
    ].join("\n");
  };

  return {
    of,
    textFor,
    review,
    mayGiveTasks(member) {
      const team = teams.of(member);
      if (!team) return false;
      const own = placeOf(team, member);
      const first = team.plan.columns.find(({ type }) => type === "work")!.places!;
      return team.plan.lines.some(({ from, to }) => from === own && first.includes(to));
    },
    list: (member) =>
      of(member).map((each) => described(each, members.stateOf(each)!.status === "free" && !work().jobOf(each) ? "free. " : "busy. ")).join("\n") || "You have no colleagues.",
    askerOf: (member) => [...open.values()].find(({ to }) => to === member)?.from,
    isAsked: (member) => [...open.values()].some(({ to }) => to === member),
    async ask(member, name, question) {
      const reached = of(member);
      const to = reached.find((each) => nameOf(each).toLowerCase() === name.toLowerCase());
      if (to === undefined) throw new F1Error("not-allowed", `You cannot reach ${name}. You can ask ${reached.map(nameOf).join(", ")}`);
      for (let next = open.get(to); next; next = open.get(next.to)) {
        if (next.to === member) throw new F1Error("conflict", `${nameOf(to)} waits for you, so it cannot answer. Decide it yourself, or ask a person if it matters`);
      }
      const before = open.get(member);
      if (before) finish(before, { text: "You have asked something else.", failed: true });
      const { promise, resolve } = Promise.withResolvers<ToolAnswer>();
      open.set(member, { from: member, fromSession: members.stateOf(member)!.session, to, question, state: "waiting", after: 0, tokensBefore: 0, answer: resolve });
      review();
      // A colleague whose task waits for its turn gets that of whoever asks it, and would otherwise never be free.
      work().review();
      return promise;
    },
  };
}
