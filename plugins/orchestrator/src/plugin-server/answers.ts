import type { Entry } from "@f1/orchestrator-sdk";

type Told = Entry & { readonly number: number };

export interface AnswersOptions {
  /** What the agent has told in its present session after an entry, in order, from its harness. */
  entriesAfter(number: number): Promise<readonly Told[]>;
  /** Whether it is finished with everything that it has been told. */
  isFinished(): boolean;
  /** Called once for each answer, with all of its text. */
  onAnswer(text: string): void;
}

/**
 * Finds the answers of one agent among its entries, for a flow. An answer is the last that the agent says before it reads the next message or is finished. What it says before it
 * uses a tool, such as "I will look", is not one. Make one with `createAnswers` for each session, and call `look` when the agent has read a message or is finished.
 */
export interface Answers {
  look(): void;
  /** Nothing is given afterwards. */
  stop(): void;
}

/** `after` is the number of the entry that has been looked at last, such as before F1 was started again. */
export function createAnswers({ entriesAfter, isFinished, onAnswer }: AnswersOptions, after = 0): Answers {
  let lookedTo = after;
  let said: string | undefined;
  let isLooking = false;
  let isDue = false;
  let isStopped = false;

  function give() {
    const text = said;
    said = undefined;
    if (text !== undefined) onAnswer(text);
  }

  async function lookNow() {
    const entries = await entriesAfter(lookedTo);
    if (isStopped) return;
    for (const { number, type, from, text, end } of entries) {
      lookedTo = Math.max(lookedTo, number);
      if (type === "tool") said = undefined;
      else if (type === "message" && from === "person") give();
      else if (type === "message" && from === "agent" && end !== undefined && text?.trim()) said = text.trim();
    }
    // It can have been told something more while its harness was asked, and what it said last is then followed by that.
    if (isFinished()) give();
  }

  return {
    look() {
      isDue = true;
      if (isLooking) return;
      isLooking = true;
      void (async () => {
        while (isDue && !isStopped) {
          isDue = false;
          await lookNow();
        }
      })()
        // The harness has gone, and its session with it.
        .catch((error: Error) => !isStopped && console.error(`An answer could not be read: ${error.message}`))
        .finally(() => (isLooking = false));
    },
    stop: () => void (isStopped = true),
  };
}
