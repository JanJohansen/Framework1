import type { Choice, Entry, Question } from "./entries.ts";
import type { ToldBy } from "./program.ts";

/** Lets the agent of a program ask a person, one question at a time. Get it with `createAsking`. */
export interface Asking {
  /** Waits for the answer, however long it takes. Fails when it is interrupted. */
  ask(question: Omit<Question, "answer" | "comment">, signal: AbortSignal): Promise<{ choice: Choice; comment?: string }>;
  /** For the message `answer`. One that nobody waits for any more does nothing. */
  answer(id: string, choice: Choice, comment?: string): void;
}

export function createAsking(tell: ToldBy): Asking {
  let open: { entry: Entry; answered(choice: Choice, comment?: string): void } | undefined;
  return {
    async ask(given, signal) {
      signal.throwIfAborted();
      const question: Question = { ...given };
      const entry = tell.begin({ type: "question", title: `${given.text} ${given.detail.split("\n")[0]}`.slice(0, 200), question });
      const { promise, resolve, reject } = Promise.withResolvers<{ choice: Choice; comment?: string }>();
      open = {
        entry,
        answered(choice, comment) {
          Object.assign(question, { answer: choice, ...(comment && { comment }) });
          resolve({ choice, ...(comment && { comment }) });
        },
      };
      const interrupt = () => reject(signal.reason);
      signal.addEventListener("abort", interrupt, { once: true });
      tell.facts({ status: "waiting", question: { id: entry.id, ...given } });
      try {
        return await promise;
      } finally {
        signal.removeEventListener("abort", interrupt);
        if (open?.entry === entry) open = undefined;
        tell.end(entry);
        tell.facts({ question: null, ...(!signal.aborted && { status: "working" }) });
      }
    },
    answer(id, choice, comment) {
      if (open?.entry.id === id && open.entry.question!.choices.includes(choice)) open.answered(choice, comment);
    },
  };
}
