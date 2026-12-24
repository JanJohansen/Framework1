import { problemWithValue } from "@f1/protocol";
import type { InputListener, ValueTypeReference } from "./define.ts";

/** A function for each input. What it accepts has been checked in the editor. */
export type InputFunctions = Record<string, InputListener<never> | undefined>;

/** What the author has said about the inputs. */
export interface DescribedInputs {
  onInput: InputFunctions;
  /** `undefined` for an input that nobody here has described. */
  valueTypeOf(input: string): ValueTypeReference | undefined;
}

/**
 * Carries out what others ask of the inputs of one object. Each value is checked and then given to the
 * function of the author, one at a time for each input. Of those that arrive in the meantime, only the latest
 * is carried out, so that a slider does not leave the owner far behind.
 *
 * When something fails, there is a text about it, until a later value succeeds or `forget` is called.
 * `createOwnedInputs` is given what to call when the texts have changed.
 *
 * The configuration of an object is carried out in the same way, by one of these with a single name in it.
 */
export interface OwnedInputs {
  /** To be called first, and again when the author has said something else. */
  describe(inputs: DescribedInputs): void;
  carryOut(input: string, value: unknown): void;
  /** One text for each input that has failed, with its name first. */
  problems(): string[];
  /** The text about the input is no longer true. Returns whether there was one. */
  forget(input: string): boolean;
  /** The input is gone, and what is still being done makes no difference any more. Returns whether there was a text about it. */
  remove(input: string): boolean;
}

/** What is known about an input that somebody has set. */
interface UsedInput {
  problem?: string;
  isBusy: boolean;
  /** The latest value that has not been given to the function yet. */
  next?: { value: unknown };
}

export function createOwnedInputs(onProblems: () => void): OwnedInputs {
  const used = new Map<string, UsedInput>();
  let described: DescribedInputs;

  /** Returns what went wrong, if anything did. */
  async function attempt(input: string, value: unknown): Promise<string | undefined> {
    const problem = problemWithValue(described.valueTypeOf(input), value);
    if (problem !== undefined) return problem;
    try {
      await (described.onInput[input] as InputListener<unknown>)(value);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }

  function forget(input: string): boolean {
    const state = used.get(input);
    const hadProblem = state?.problem !== undefined;
    if (state) state.problem = undefined;
    return hadProblem;
  }

  return {
    describe(inputs) {
      described = inputs;
    },
    async carryOut(input, value) {
      const state = used.getOrInsertComputed(input, () => ({ isBusy: false }));
      state.next = { value };
      if (state.isBusy) return;
      state.isBusy = true;
      while (state.next) {
        const { value: latest } = state.next;
        state.next = undefined;
        const problem = await attempt(input, latest);
        // The input has been removed. If it has returned, that is a new beginning.
        if (used.get(input) !== state) return;
        const hadProblem = forget(input);
        state.problem = problem;
        // Also when it is the same text as before. It is then sent again, and gets a new timestamp.
        if (hadProblem || problem !== undefined) onProblems();
      }
      state.isBusy = false;
    },
    problems: () => [...used].flatMap(([input, { problem }]) => (problem === undefined ? [] : `${input}: ${problem}`)),
    forget,
    remove(input) {
      const hadProblem = forget(input);
      used.delete(input);
      return hadProblem;
    },
  };
}
