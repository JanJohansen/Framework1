import type { AgentTool, Entry, SessionStart } from "@orchestrator/sdk";
import type { Told, ToldBy } from "@orchestrator/sdk/program";
import { askModel, listModels, type KnownModel, type Message, type ToolCall } from "./model.ts";
import type { ModelSettings } from "./simple-harness.ts";

/** After so many requests for one message, a person must say that it may go on. */
const mostRequests = 40;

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
  let running: AbortController | undefined;
  let tokensUsed = 0;
  let known: KnownModel[] = [];

  /** Works until there is nothing more to do. A session that has been left goes on for nobody, and must not touch the new one. */
  async function work() {
    const mine = (running = new AbortController());
    const session = start!;
    const messages = conversation;
    const isPresent = () => messages === conversation;
    tell.facts({ status: "working" });
    try {
      for (let requests = 0; ; requests++) {
        for (const { text, from } of waiting.splice(0)) {
          tell.note({ type: "message", from: "person", title: text.slice(0, 200), text: from ? `${from}: ${text}` : text });
          messages.push({ role: "user", content: from ? `${from} says: ${text}` : text });
          requests = 0;
        }
        if (requests >= mostRequests) return void note(`It stopped after ${mostRequests} requests to the model. Write to it if it may go on.`);
        const calls = await ask(session, messages, mine.signal);
        for (const [index, call] of calls.entries()) {
          try {
            messages.push({ role: "tool", tool_call_id: call.id, content: await use(session, call, mine.signal) });
          } catch (error) {
            // Each tool that was asked for must have a result, or the model does not understand the conversation.
            for (const { id } of calls.slice(index)) messages.push({ role: "tool", tool_call_id: id, content: "The person interrupted before this was done." });
            throw error;
          }
        }
        if (calls.length === 0 && waiting.length === 0) return;
      }
    } catch (error) {
      if (isPresent()) note(mine.signal.aborted ? "It was interrupted." : `It stopped, since something went wrong: ${(error as Error).message}`);
    } finally {
      if (running === mine) running = undefined;
      if (!running && waiting.length > 0) void work();
      else if (!running) tell.facts({ status: "free" });
    }
  }

  const note = (text: string) => tell.note({ type: "message", from: "harness", title: text, text });

  async function ask({ instructions, tools }: SessionStart, messages: Message[], signal: AbortSignal): Promise<ToolCall[]> {
    const model = models[0] ?? known[0]?.id;
    if (!model) throw new Error("No model has been chosen, and the program with the models has none");
    const request: NonNullable<Entry["request"]> = { model, messages: messages.length + 1, instructions };
    const entry = tell.begin({ type: "request", title: model.split("/").at(-1)!, request });
    tell.facts({ model });
    try {
      const answer = await askModel(settings, model, [{ role: "system", content: instructions }, ...messages], tools.map(describe), signal, ({ says, thoughts }) => tell.writing(entry.id, says, thoughts));
      Object.assign(request, { says: answer.says, ...(answer.thoughts && { thoughts: answer.thoughts }), tokensIn: answer.tokensIn, tokensOut: answer.tokensOut });
      tokensUsed += (answer.tokensIn ?? 0) + (answer.tokensOut ?? 0);
      tell.facts({ tokensUsed, contextUsed: (answer.tokensIn ?? 0) + (answer.tokensOut ?? 0), contextSize: known.find(({ id }) => id === model)?.contextSize ?? null });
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

  async function use({ tools }: SessionStart, call: ToolCall, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    const { name } = call.function;
    const given = argumentsOf(call);
    const tool: NonNullable<Entry["tool"]> = { name, arguments: given ?? {} };
    const entry = tell.begin({ type: "tool", title: `${name} ${Object.values(given ?? {})[0] ?? ""}`.trim().slice(0, 200), tool });
    try {
      if (!given) Object.assign(tool, { result: "The arguments must be a JSON object.", failed: true });
      else if (!tools.some((each) => each.name === name)) Object.assign(tool, { result: `There is no tool ${name}.`, failed: true });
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
    return tool.result!;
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
    tokensUsed = 0;
  }

  return {
    settings({ settings: given }) {
      settings = given as unknown as ModelSettings;
      // Only for how much room there is, so it is no problem when it fails.
      if (settings.address) listModels(settings).then((found) => (known = found), () => {});
    },
    models: (message) => void (models = message.models),
    mode() {},
    allowed() {},
    start(message) {
      leave();
      start = message.start;
      send(start.text);
    },
    send: ({ text, from }) => (start ? send(text, from) : void note("It has not been given a task yet, so it cannot be told anything.")),
    interrupt: () => running?.abort(),
    stop() {
      leave();
      start = undefined;
      tell.facts({ status: "free" });
    },
    answer() {},
    ended: () => leave(),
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

/** Fails as soon as it is interrupted, also when the answer never comes. */
export function orInterrupted<Result>(promise: Promise<Result>, signal: AbortSignal): Promise<Result> {
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    promise.then(resolve, reject);
  });
}
