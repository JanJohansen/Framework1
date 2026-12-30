import type { SessionStart } from "@orchestrator/sdk";
import { createGuardedTools } from "@orchestrator/sdk/guard";
import { listModels, type KnownModel, type ModelSettings } from "@orchestrator/sdk/models";
import type { Told, ToldBy } from "@orchestrator/sdk/program";
import { startSession, type PiSession } from "./pi-session.ts";

/** One agent that works in Pi, with a new Pi for each session. `runProgram` gives it what to tell F1 with, and calls what it returns. */
export function createPiAgent(tell: ToldBy): Told {
  let settings: ModelSettings = { address: "" };
  let models: readonly string[] = [];
  let session: PiSession | undefined;
  /** What the program with the models has. Missing when it could not be asked. */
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
      tell, guarded, start, settings, models,
      // If it did not answer when the settings came, it may do so now, and otherwise says why.
      known: known.then((found) => found ?? listModels(settings)),
      onLost() {
        if (session === mine) session = undefined;
      },
    }));
    mine.send(start.text);
  }

  return {
    settings({ settings: given }) {
      settings = given as unknown as ModelSettings;
      if (settings.address) known = listModels(settings).catch(() => undefined);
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
