import type { Column } from "../types/own-types.ts";
import type { Task, UserRequest } from "./tasks.ts";
import type { Team } from "./teams.ts";

/* What agents are told about their work. The rest of their instructions is in their definition. */

export const taskText = (task: Task, team: Team): string => {
  const { title, description, notes, folder, request } = task.kept;
  const parts = [`${task.label}: ${title}`, description || "It has no description. Ask if you cannot tell what is meant."];
  if (notes.length > 0) parts.push(`What has been said about it so far, the oldest first:\n${notes.map(({ from, text, isBack }) => `- ${from}${isBack ? " sent it back" : ""}: ${text}`).join("\n")}`);
  if (folder !== undefined && folder !== team.works.folder) parts.push("The project is in your folder, in a copy that is only for this task. What has been done for it so far is there.");
  if (request !== undefined) parts.push("It is a part of something larger. Other parts have tasks of their own, so do only this one.");
  return parts.join("\n\n");
};

/** What holds for the agent that has a task in a column. */
export function taskInstructions(team: Team, column: Column): string {
  const { columns } = team.plan;
  const place = columns.indexOf(column);
  const next = columns[place + 1]!;
  const isBackPossible = workBefore(team, column) !== undefined;
  return [
    `You have one task, which is in the column “${column.name}” of the board.`,
    `When you are finished, use the tool report with the outcome done. The task then goes to ${next.type === "done" ? "the main branch" : `“${next.name}”`}.${isBackPossible ? " If something is wrong with it, use the outcome back, and say exactly what. Whoever did it then gets it again." : ""}`,
    "If you cannot go on, use the outcome stuck and say why. A person then looks at it.",
    "Nobody sees that you are finished before you have used report. What you have changed is saved in Git for you, so you need no Git commands.",
  ].join("\n");
}

/** `made` are the tasks that there are for it already, such as after a restart. */
export const requestText = (request: UserRequest, made: readonly Task[]): string =>
  [`${request.label}, from a person:\n\n${request.kept.description}`, ...(made.length > 0 ? [`You have made these tasks for it already:\n${made.map(({ label, kept }) => `- ${label}: ${kept.title}`).join("\n")}\nMake only what is missing.`] : [])].join("\n\n");
export const requestInstructions = "You have been given a user request. Refine it into tasks with the tool give_task, one for each. When you have given all of them, use the tool report with the outcome done. If you cannot go on, use the outcome stuck and say why.";

/** A question from a colleague. Its name stands before it. */
export const askedText = (name: string, question: string) => `${question}\n\nWhat you say when you are finished is the answer that ${name} gets. It is not a task, so do not use the tool report for it, and change no files.`;
export const answerInstructions = "A colleague asks you something. Answer it as shortly as you can. What it works on is in your folder, if you need to look at it.";

/** For an agent that has stopped without a report. */
export const nudge = "You have stopped, but you have not used the tool report, so nobody knows whether you are finished. If you are, use report with the outcome done. If you are not, go on. If you cannot go on, use report with the outcome stuck.";
export const goOnText = "Go on where you were.";

export const conflictText = (files: readonly string[], branch: string): string =>
  `It was approved, but ${branch} has been changed in the same places meanwhile. These files now have both versions, between the marks <<<<<<<, ======= and >>>>>>>: ${files.join(", ")}. Make them right so that both changes hold, take the marks away, and run the tests again.`;

/** The nearest column before this one in which somebody works. */
export const workBefore = (team: Team, column: Column): Column | undefined => team.plan.columns.slice(0, team.plan.columns.indexOf(column)).findLast(({ type }) => type === "work");
