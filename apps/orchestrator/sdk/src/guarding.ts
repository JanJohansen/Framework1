/** What a harness needs to keep an agent in its folder: the guard, the questions, and the only place that starts commands. */
export { allowedText, isInside, mayRead, mayRun, mayWrite, realPlace, type Decision } from "./guard.ts";
export { createAsking, type Asking } from "./asking.ts";
export { endCommands, runCommand } from "./run-command.ts";
