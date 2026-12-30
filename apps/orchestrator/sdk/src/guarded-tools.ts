import { createAsking } from "./asking.ts";
import type { AgentTool, Choice, Entry, Mode, SessionStart, ToolAnswer } from "./entries.ts";
import { allowedText } from "./guard.ts";
import type { ToldBy } from "./program.ts";
import { projectTools, wishOf } from "./project-tools.ts";
import { endCommands } from "./run-command.ts";

/**
 * All that an agent can do, for the program of a harness: the tools for its project, which the guard decides about, and those of F1. Get it with `createGuardedTools`.
 * Offer the model what `offered` gives, carry out each use with `use`, and tell the model what comes of it. A harness must have no other way to do something, so its own
 * tools are off.
 */
export interface GuardedTools {
  /** What the model is offered in the session. */
  offered(session: SessionStart): readonly AgentTool[];
  /** The instructions of the session, with what may be done as it is now. */
  instructions(session: SessionStart): string;
  /** Asks the guard, and the person if the guard cannot decide, and tells F1 about all of it. `given` is `undefined` when the model wrote something that cannot be read. Fails only when it is interrupted. */
  use(session: SessionStart, name: string, given: Record<string, unknown> | undefined, signal: AbortSignal): Promise<ToolAnswer>;
  /* For the messages of the same names. */
  setMode(mode: Mode): void;
  setAllowed(commands: readonly string[]): void;
  answer(question: string, choice: Choice, comment?: string): void;
  /** Ends every command that still runs. */
  ended(): Promise<void>;
}

export function createGuardedTools(tell: ToldBy): GuardedTools {
  let mode: Mode = "Manual";
  let allowed: readonly string[] = [];
  const asking = createAsking(tell);

  async function permissionFor(name: string, given: Record<string, unknown>, folder: string, signal: AbortSignal) {
    const { decision, text, detail, command, run } = wishOf(name, given, { folder, mode, allowed });
    if (decision.may !== "ask") return { may: decision.may === "yes", because: decision.because, run };
    const { choice, comment } = await asking.ask({ text: `${text} ${decision.because}`, detail, ...(command !== undefined && { command }), choices: command !== undefined ? ["yes", "always", "no"] : ["yes", "no"] }, signal);
    if (choice === "no") return { may: false, because: `The person said no.${comment ? ` They wrote: ${comment}` : ""} ${allowedText(allowed)}`, run };
    if (choice === "always" && command !== undefined && !allowed.includes(command)) {
      allowed = [...allowed, command];
      tell.facts({ allowedCommands: allowed });
    }
    return { may: true, because: `The person said ${choice === "always" ? "always" : "yes"}`, run };
  }

  return {
    offered: ({ tools }) => [...projectTools, ...tools],
    // The mode and the list can change at any time.
    instructions: ({ instructions }) => `${instructions}\n\nThe permission mode is ${mode}. ${allowedText(allowed)}`,
    async use({ folder, tools }, name, given, signal) {
      signal.throwIfAborted();
      const isForProject = projectTools.some((each) => each.name === name);
      // It can wait for a person, so it comes before the tool itself begins.
      const permission = given && isForProject ? await permissionFor(name, given, folder, signal) : undefined;
      const tool: NonNullable<Entry["tool"]> = { name, arguments: given ?? {}, ...(permission?.may && { allowedBy: permission.because }) };
      const entry = tell.begin({ type: "tool", title: `${name} ${Object.values(given ?? {})[0] ?? ""}`.trim().slice(0, 200), tool });
      try {
        if (!given) Object.assign(tool, { result: "The arguments must be a JSON object.", failed: true });
        else if (permission) {
          const { output, failed } = permission.may ? await permission.run(signal) : { output: permission.because, failed: true };
          Object.assign(tool, { result: output, ...(failed && { failed }) });
        } else if (!tools.some((each) => each.name === name)) Object.assign(tool, { result: `There is no tool ${name}.`, failed: true });
        else {
          const answer = await orInterrupted(tell.use(name, given), signal);
          Object.assign(tool, { result: answer.text, ...(answer.failed && { failed: true }) });
        }
      } catch (error) {
        Object.assign(tool, { result: signal.aborted ? "Interrupted" : (error as Error).message, failed: true });
      } finally {
        tell.end(entry);
      }
      signal.throwIfAborted();
      return { text: tool.result!, ...(tool.failed && { failed: true }) };
    },
    setMode: (next) => void (mode = next),
    setAllowed: (commands) => void (allowed = commands),
    answer: (question, choice, comment) => asking.answer(question, choice, comment),
    ended: endCommands,
  };
}

/** Fails as soon as it is interrupted, also when the answer never comes. */
function orInterrupted<Result>(promise: Promise<Result>, signal: AbortSignal): Promise<Result> {
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    promise.then(resolve, reject);
  });
}
