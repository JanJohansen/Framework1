import type { AgentTool, Entry, SessionStart } from "@orchestrator/sdk";
import { createGuardedTools } from "@orchestrator/sdk/guard";
import { listModels, type KnownModel, type ModelSettings } from "@orchestrator/sdk/models";
import type { Told, ToldBy } from "@orchestrator/sdk/program";
import { askModel, type Message, type ToolCall } from "./model.ts";

/**
 * The loop of one agent: it sends the conversation to the model, carries out the tools that the model asks for, and sends the results, until the model asks for none.
 * `runProgram` gives it what to tell F1 with, and calls what it returns.
 */
export function createLoop(tell: ToldBy): Told {
  let settings: ModelSettings = { address: "" };
  let models: readonly string[] = [];
  let start: SessionStart | undefined;
  let conversation: Message[] = [];
  /** What has been sent and not read yet. */
  let waiting: { text: string; from?: string }[] = [];
  /** What was waiting when it was interrupted. It is read when the agent is next told something. */
  let unread: typeof waiting = [];
  let running: AbortController | undefined;
  let tokensUsed = 0;
  /** What the program with the models has. Missing when it could not be asked. */
  let known: Promise<KnownModel[] | undefined> = Promise.resolve(undefined);
  const guarded = createGuardedTools(tell);

  /** Works until there is nothing more to do. A session that has been left goes on for nobody, and must not touch the new one. */
  async function work() {
    const mine = (running = new AbortController());
    const session = start!;
    const messages = conversation;
    const isPresent = () => messages === conversation;
    tell.facts({ status: "working" });
    try {
      for (let requests = 0; ; requests++) {
        for (const { text, from } of [...unread.splice(0), ...waiting.splice(0)]) {
          tell.note({ type: "message", from: "person", title: text.slice(0, 200), text: from ? `${from}: ${text}` : text });
          messages.push({ role: "user", content: from ? `${from} says: ${text}` : text });
          requests = 0;
        }
        if (requests >= session.mostRequests) return void noteProblem(`It has made ${session.mostRequests} requests to the model. Write to it if it may go on.`);
        const calls = await ask(session, messages, mine.signal);
        for (const [index, call] of calls.entries()) {
          try {
            messages.push({ role: "tool", tool_call_id: call.id, content: (await guarded.use(session, call.function.name, argumentsOf(call), mine.signal)).text });
          } catch (error) {
            // Each tool that was asked for must have a result, or the model does not understand the conversation.
            for (const { id } of calls.slice(index)) messages.push({ role: "tool", tool_call_id: id, content: "The person interrupted before this was done." });
            throw error;
          }
        }
        if (calls.length === 0 && waiting.length === 0) return;
      }
    } catch (error) {
      if (isPresent() && mine.signal.aborted) note("It was interrupted.");
      else if (isPresent()) noteProblem((error as Error).message);
    } finally {
      if (running === mine) running = undefined;
      if (!running && waiting.length > 0) void work();
      else if (!running) tell.facts({ status: "free" });
    }
  }

  const note = (text: string) => tell.note({ type: "message", from: "harness", title: text, text });
  /** Why it stops, although nobody has asked it to. */
  function noteProblem(problem: string) {
    note(`It stopped by itself: ${problem}`);
    tell.facts({ problem });
  }

  /** Asks the first model that answers, in the order in which they were given. */
  async function ask(session: SessionStart, messages: Message[], signal: AbortSignal): Promise<ToolCall[]> {
    // If it did not answer when the settings came, it may do so now, and otherwise says why.
    const candidates = models.length > 0 ? models : ((await known) ?? (await listModels(settings))).slice(0, 1).map(({ id }) => id);
    signal.throwIfAborted();
    if (candidates.length === 0) throw new Error("No model has been chosen, and the program with the models has none");
    for (const [index, model] of candidates.entries()) {
      try {
        return await askOne(model, session, messages, signal);
      } catch (error) {
        const next = candidates[index + 1];
        if (signal.aborted || next === undefined) throw error;
        note(`${model} could not be used: ${(error as Error).message}. ${next} is used instead.`);
      }
    }
    throw new Error("No model answered");
  }

  async function askOne(model: string, session: SessionStart, messages: Message[], signal: AbortSignal): Promise<ToolCall[]> {
    const system = guarded.instructions(session);
    const request: NonNullable<Entry["request"]> = { model, messages: messages.length + 1, instructions: system };
    const entry = tell.begin({ type: "request", title: model.split("/").at(-1)!, request });
    try {
      const answer = await askModel(settings, model, [{ role: "system", content: system }, ...messages], guarded.offered(session).map(describe), signal, ({ says, thoughts }) => tell.writing(entry.id, says, thoughts));
      Object.assign(request, { says: answer.says, ...(answer.thoughts && { thoughts: answer.thoughts }), tokensIn: answer.tokensIn, tokensOut: answer.tokensOut });
      const tokens = (answer.tokensIn ?? 0) + (answer.tokensOut ?? 0);
      tokensUsed += tokens;
      tell.facts({ model, tokensUsed, contextUsed: tokens, contextSize: (await known)?.find(({ id }) => id === model)?.contextSize ?? null });
      if (answer.reason === "length") throw new Error("The answer of the model was too long and was cut off");
      messages.push({ role: "assistant", content: answer.says || null, ...(answer.thoughts && { reasoning_content: answer.thoughts }), ...(answer.calls.length > 0 && { tool_calls: answer.calls }) });
      return answer.calls;
    } catch (error) {
      request.error = signal.aborted ? "Interrupted" : (error as Error).message;
      throw error;
    } finally {
      tell.end(entry);
      if (request.says?.trim() && !request.error) tell.note({ type: "message", from: "agent", title: request.says.trim().slice(0, 200), text: request.says.trim() });
    }
  }

  function send(text: string, from?: string) {
    waiting.push({ text, ...(from !== undefined && { from }) });
    if (!running) void work();
  }

  function leave() {
    running?.abort();
    running = undefined;
    conversation = [];
    waiting = [];
    unread = [];
    tokensUsed = 0;
  }

  return {
    settings({ settings: given }) {
      settings = given as unknown as ModelSettings;
      // When it fails, a session asks again if it needs to, and then says why.
      if (settings.address) known = listModels(settings).catch(() => undefined);
    },
    models: (message) => void (models = message.models),
    mode: (message) => guarded.setMode(message.mode),
    allowed: (message) => guarded.setAllowed(message.commands),
    start(message) {
      leave();
      start = message.start;
      guarded.setAllowed(start.allowedCommands);
      send(start.text);
    },
    send: ({ text, from }) => (start ? send(text, from) : void note("It has not been given a task yet, so it cannot be told anything.")),
    interrupt() {
      unread.push(...waiting.splice(0));
      running?.abort();
    },
    stop() {
      leave();
      start = undefined;
      tell.facts({ status: "free" });
    },
    answer: ({ question, choice, comment }) => guarded.answer(question, choice, comment),
    async ended() {
      leave();
      await guarded.ended();
    },
  };
}

const describe = ({ name, description, parameters }: AgentTool) => ({ type: "function", function: { name, description, parameters } });

function argumentsOf(call: ToolCall): Record<string, unknown> | undefined {
  try {
    const given = JSON.parse(call.function.arguments || "{}");
    return typeof given === "object" && given !== null && !Array.isArray(given) ? given : undefined;
  } catch {
    return undefined;
  }
}
