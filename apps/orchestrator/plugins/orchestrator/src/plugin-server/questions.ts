import { defineType, F1Error, notificationsFrom, type Client } from "@f1/sdk";
import { questionTypeName, type AnswerChoice } from "../types/own-types.ts";

const questionType = defineType({
  name: questionTypeName,
  names: { one: "Question", several: "Questions" },
  description: "What an agent waits for a person to answer",
  outputs: {
    text: { portType: "state", valueType: "string@1", name: "Question", description: "What is asked" },
    detail: { portType: "state", valueType: "string@1", name: "Detail", description: "All that is needed to answer, such as the whole command or the change of a file" },
    choices: { portType: "state", valueType: "json@1", name: "Choices", description: "The answers that there are" },
    entry: { portType: "state", valueType: "string@1", name: "Entry", description: "Which entry in the log it is" },
    asked: { portType: "state", valueType: "date-time@1", name: "Asked", description: "When it was asked" },
  },
  calls: {
    answer: {
      name: "Answer",
      description: "The agent goes on with the answer",
      forAdministrators: true,
      arguments: { choice: { valueType: "string@1" }, comment: { valueType: { type: "string@1", maxLength: 10_000 }, optional: true } },
    },
  },
});

export interface QuestionGiven {
  /** Unique among the open questions, of small letters, digits and `-`. */
  readonly key: string;
  /** What people read first, such as `Developer 1 asks`. */
  readonly name: string;
  /** The ID of the agent that asks, if one does. */
  readonly member?: string;
  readonly text: string;
  readonly detail?: string;
  readonly choices: readonly AnswerChoice[];
  readonly entry?: string;
  /** The ID of the task that it is about. */
  readonly task?: string;
  /** Where the page shows it, as in a web address. */
  readonly leadsTo: string;
  onAnswer(choice: string, comment: string | undefined): Promise<void> | void;
}

/**
 * The questions that wait for a person. Get them with `startQuestions`. Each is an object while it waits, so that it can be shown and answered anywhere, and administrators
 * get a notification.
 */
export interface Questions {
  open(given: QuestionGiven): void;
  /** Whoever asked does not wait any more. Does nothing when there is no such question. */
  close(key: string): void;
}

export function startQuestions(f1: Client): Questions {
  const notifications = notificationsFrom(f1, "asking-agents", { name: "Agents that ask", description: "Notifies when an agent waits for an answer" });
  const open = new Map<string, { remove(): void }>();
  const report = (error: Error) => console.error(`A notification about a question: ${error.message}`);
  // Nothing from the last time is open any more, until an agent asks again.
  notifications.end().catch(report);

  function close(key: string) {
    if (!open.has(key)) return;
    open.get(key)!.remove();
    open.delete(key);
    notifications.end(key).catch(report);
  }

  return {
    close,
    open({ key, name, member, text, detail, choices, entry, task, leadsTo, onAnswer }) {
      if (open.has(key)) return;
      const object = f1.announce(`question-${key}`, {
        type: [questionType],
        name,
        tags: { ...(member !== undefined && { member: [member] }), ...(task !== undefined && { task: [task] }) },
        outputs: { text: { value: text }, choices: { value: choices }, asked: { value: Date.now() }, ...(detail && { detail: { value: detail } }), ...(entry !== undefined && { entry: { value: entry } }) },
        onCall: {
          async answer({ choice, comment }) {
            if (!choices.some(({ value }) => value === choice)) throw new F1Error("invalid", `The answer must be one of ${choices.map(({ value }) => value).join(", ")}`);
            // Two people can answer at the same time, and only the first one counts.
            if (!open.has(key)) throw new F1Error("conflict", "Somebody has answered it already");
            await onAnswer(choice, comment?.trim() || undefined);
            close(key);
          },
        },
      });
      open.set(key, object);
      // A command is what is asked about, while other details are to be read on the page.
      const shownText = detail && entry !== undefined ? `${text}\n${detail.split("\n")[0]!.slice(0, 200)}` : text;
      notifications.show({ key, title: name, text: shownText, level: "warning", to: ["role:administrator"], about: member ?? task ?? `${f1.name}/question-${key}`, leadsTo }).catch(report);
    },
  };
}
