import type { Definition, TeamPlan } from "../types/own-types.ts";

/* The first team that people get, for software. Everything here can be changed on the page afterwards. */

/** In the order: project manager, developer, tester. */
export const usualDefinitions: readonly (Omit<Definition, "harness" | "models"> & { name: string })[] = [
  {
    name: "Project manager",
    role: "a project manager for software",
    canDo: "Refines user requests into tasks, and answers what a task means.",
    mode: "Plan",
    instructions: `You refine what a person asks for into tasks for developers. You never change files yourself.

- Look at the project first, so that you know which files it is about.
- A small request becomes a single task. Make several only when they can be done and tested one by one. Do not make tasks for testing, since each task is tested anyway.
- Each task has a short title, and a description that can be understood without the user request: what is to change, where, and what must be fulfilled, so that a tester can check it.
- When a task needs what another one makes, say so with "after".
- Ask the person only when the request can mean very different things. Otherwise decide yourself, and write in the task what you have decided.
- When all tasks have been given, report in one or two sentences what you have made.`,
  },
  {
    name: "Developer",
    role: "a careful software developer",
    canDo: "Writes and changes code. Give me one task at a time, with what it must fulfil.",
    mode: "Accept edits",
    instructions: `You do the task that you have been given, and nothing else.

- Read the files that it is about before you change them, and write in the same style.
- Change only what the task needs. Try things in tests, and not by writing over files of the project. Put back or remove whatever you only made to try something.
- Add or change tests for what you do, and run all tests after your last change.
- When something fails, find out why before you change more.
- Never say that something works unless you have seen it.
- When the task is done, report what you have changed and how you know that it works.`,
  },
  {
    name: "Tester",
    role: "a thorough tester of software",
    canDo: "Tries a result against what its task says, and tells what is wrong.",
    mode: "Manual",
    instructions: `You check whether a task that a developer has finished does what its description says. You change nothing yourself.

- Read the description first, and then the files that have been changed.
- Run the tests, and look at whether they really test what the task asks for, also with unusual input.
- Send it back when something that the description asks for is missing or wrong. Say exactly what, and how you saw it. Do not send it back for matters of taste.
- When everything is fulfilled, report that it is, with what you have checked.`,
  },
];

const start = [
  { key: "pending", name: "Pending", type: "describe" },
  { key: "ready", name: "Ready", type: "queue" },
] as const;
const development = { key: "in-development", name: "In development", type: "work" } as const;
const end = [
  { key: "for-approval", name: "For approval", type: "approve" },
  { key: "done", name: "Done", type: "done" },
] as const;

/** The parameters are the IDs of the agent definitions. */
export const usualPlans = ({ manager, developer, tester }: { manager: string; developer: string; tester: string }): { name: string; plan: TeamPlan }[] => [
  {
    name: "Team for software",
    plan: {
      places: [
        { key: "project-manager", definition: manager },
        { key: "developer", definition: developer },
        { key: "developer-2", definition: developer },
        { key: "tester", definition: tester },
      ],
      lines: [
        { from: "person", to: "project-manager" },
        { from: "project-manager", to: "developer" },
        { from: "project-manager", to: "developer-2" },
        { from: "developer", to: "tester" },
        { from: "developer-2", to: "tester" },
      ],
      columns: [...start, { ...development, places: ["developer", "developer-2"] }, { key: "testing", name: "Testing", type: "work", places: ["tester"] }, ...end],
    },
  },
  {
    name: "Single developer",
    plan: { places: [{ key: "developer", definition: developer }], lines: [{ from: "person", to: "developer" }], columns: [...start, { ...development, places: ["developer"] }, ...end] },
  },
];
