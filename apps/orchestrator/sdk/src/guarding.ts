/** After so many requests to a model for one message, a person must say that the agent may go on. */
export const mostRequests = 40;

/** What the program of a harness needs so that its agent does only what it may. */
export { createGuardedTools, type GuardedTools } from "./guarded-tools.ts";
