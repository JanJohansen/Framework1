import { listModels, type KnownModel, type ModelAccess } from "@f1/model-providers-sdk/connection";
import type { SessionStart } from "@f1/orchestrator-sdk";
import { createGuardedTools } from "@f1/orchestrator-sdk/guard";
import type { Told, ToldBy } from "@f1/orchestrator-sdk/program";
import { startSession, type PiSession } from "./pi-session.ts";

/** One agent that works in Pi, with a new Pi for each session. `runProgram` gives it what to tell F1 with, and calls what it returns. */
export function createPiAgent(tell: ToldBy): Told {
  let access: ModelAccess = {};
  let models: readonly string[] = [];
  let session: PiSession | undefined;
  /** The models that there are. Missing when they could not be asked for. */
  let known: Promise<KnownModel[] | undefined> = Promise.resolve(undefined);
  const guarded = createGuardedTools(tell);
  /** The sessions that have been left and are still ending. */
  const ending = new Set<Promise<void>>();

  function leave() {
    const left = session?.end();
    session = undefined;
    if (left) ending.add(left.finally(() => ending.delete(left)));
  }

  function begin(start: SessionStart) {
    leave();
    guarded.setAllowed(start.allowedCommands);
    const mine = (session = startSession({
      tell, guarded, start, models,
      // It can change during the session.
      access: () => access,
      // If it did not answer when the settings came, it may do so now, and otherwise says why.
      known: known.then((found) => found ?? listModels(access)),
      onLost() {
        if (session === mine) session = undefined;
      },
    }));
    mine.send(start.text);
  }

  return {
    settings({ settings: given }) {
      access = given as ModelAccess;
      known = listModels(access).catch(() => undefined);
    },
    models(message) {
      models = message.models;
      session?.setModels(models);
    },
    mode: (message) => guarded.setMode(message.mode),
    allowed: (message) => guarded.setAllowed(message.commands),
    start: (message) => begin(message.start),
    send({ text, from }) {
      const why = "It has no session, so it cannot be told anything. Give it a task.";
      if (session) session.send(text, from);
      else tell.note({ type: "message", from: "harness", title: why, text: why });
    },
    interrupt: () => session?.interrupt(),
    stop() {
      leave();
      tell.facts({ status: "free" });
    },
    answer: ({ question, choice, comment }) => guarded.answer(question, choice, comment),
    async ended() {
      leave();
      await Promise.all([guarded.ended(), ...ending]);
    },
  };
}
