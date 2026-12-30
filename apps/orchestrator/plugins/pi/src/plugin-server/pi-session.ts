import type { Entry, SessionStart, ToolAnswer } from "@orchestrator/sdk";
import { mostRequests, type GuardedTools } from "@orchestrator/sdk/guard";
import { noAnswer, whyRefused, type KnownModel, type ModelSettings } from "@orchestrator/sdk/models";
import type { ToldBy } from "@orchestrator/sdk/program";
import { findPi, notInstalled } from "./find-pi.ts";
import { provider, type Asked } from "./messages.ts";
import { startPi, type PiAnswer, type PiEvent, type PiProcess } from "./pi-process.ts";

/** A session of an agent, in a Pi of its own. Get it with `startSession`. */
export interface PiSession {
  send(text: string, from?: string): void;
  interrupt(): void;
  setModels(models: readonly string[]): void;
  /** Leaves the session. Nothing more is told about it. */
  end(): Promise<void>;
}

export interface SessionOptions {
  readonly tell: ToldBy;
  readonly guarded: GuardedTools;
  readonly start: SessionStart;
  readonly settings: ModelSettings;
  /** In the order in which they are tried. */
  readonly models: readonly string[];
  /** What the program with the models has. Fails with the reason if it does not answer. */
  readonly known: Promise<readonly KnownModel[]>;
  /** Pi has ended by itself, or could not be started, so the session is over. */
  onLost(): void;
}

/** For a model whose program does not say how much it can hold. */
const usualContextSize = 32_000;
/** Pi can only go on when it is told something. */
const goOn = { type: "prompt", message: "Go on.", streamingBehavior: "steer" };

/** Starts Pi for the session, tells F1 about all that Pi tells, and lets F1 carry out the tools. */
export function startSession({ tell, guarded, start, settings, models, known, onLost }: SessionOptions): PiSession {
  let candidates = models;
  /** Which of them is used. */
  let place = 0;
  let sizes = new Map<string, number | undefined>();
  let pi: PiProcess | undefined;
  let isOver = false;
  let isWorking = false;
  /** Interrupted, and told nothing since. What was not read then is read when it is next told something. */
  let mustRest = false;
  /** Interrupted by a person, or stopped here. The tools listen to it. */
  let stopping = new AbortController();
  /** What has been sent and not read yet. `sent` is how Pi was told. */
  let waiting: { text: string; from?: string; sent: string }[] = [];
  let requests = 0;
  let tokensUsed = 0;
  let runs = 0;
  let request: Entry | undefined;
  /** Why the last request to a model failed. */
  let failure: string | undefined;
  /** The uses of tools that F1 knows about. Pi refuses some by itself, such as one with wrong arguments. */
  const used = new Set<string>();
  const given = new Map<string, Record<string, unknown>>();

  const note = (text: string) => void tell.note({ type: "message", from: "harness", title: text.slice(0, 200), text });
  /** Why it stops, although nobody has asked it to. */
  function noteProblem(problem: string) {
    note(`It stopped by itself: ${problem}`);
    tell.facts({ problem });
  }
  const noteMessage = ({ text, from }: { text: string; from?: string }) => void tell.note({ type: "message", from: "person", title: text.slice(0, 200), text: from ? `${from}: ${text}` : text });

  // It may never be looked at, when Pi is not there.
  known.catch(() => {});
  const begun = begin();

  async function begin() {
    try {
      const program = findPi();
      if (!program) throw new Error(notInstalled);
      const found = await known;
      sizes = new Map(found.map(({ id, contextSize }) => [id, contextSize]));
      if (candidates.length === 0) candidates = found.slice(0, 1).map(({ id }) => id);
      if (candidates.length === 0) throw new Error("No model has been chosen, and the program with the models has none");
      if (isOver) return;
      const all = [...new Set([...candidates, ...sizes.keys()])];
      const started = await startPi({
        program, key: settings.key, onAsk, onEvent, onLost: lost,
        setup: { address: settings.address, models: all.map((id) => ({ id, contextSize: sizes.get(id) ?? usualContextSize })), tools: guarded.offered(start) },
      });
      if (isOver) return void (await started.end());
      await started.request({ type: "set_auto_retry", enabled: false });
      await useModel(started);
      if (isOver) return void (await started.end());
      pi = started;
      for (const { sent } of waiting) prompt(sent);
    } catch (error) {
      lost((error as Error).message);
    }
  }

  const useModel = (process: PiProcess) => process.request({ type: "set_model", provider, modelId: candidates[place]! });

  /** Pi reads it before its next request, or begins to work. */
  function prompt(sent: string) {
    pi?.request({ ...goOn, message: sent }).catch((error: Error) => {
      if (isOver) return;
      noteProblem(`Pi did not take the message: ${error.message}`);
      void settle();
    });
  }

  function lost(reason: string) {
    if (isOver) return;
    isOver = true;
    stopping.abort();
    waiting.forEach(noteMessage);
    endRequest("Pi has ended");
    noteProblem(reason);
    tell.facts({ status: "free" });
    onLost();
  }

  function endRequest(error: string) {
    if (!request) return;
    request.request!.error = error;
    tell.end(request);
    request = undefined;
  }

  async function onAsk(asked: Asked): Promise<{ instructions: string } | ToolAnswer> {
    if (asked.ask === "use") {
      used.add(asked.id);
      return guarded.use(start, asked.tool, asked.given, stopping.signal);
    }
    const instructions = guarded.instructions(start);
    if (mustRest) {
      // Pi goes on by itself with what was waiting when it was interrupted. It has read that now, and is stopped before the model is asked.
      pi?.request({ type: "abort" }).catch(() => {});
      return { instructions };
    }
    if (++requests > mostRequests) {
      if (!stopping.signal.aborted) stop(`It has made ${mostRequests} requests to the model. Write to it if it may go on.`, noteProblem);
    } else request = tell.begin({ type: "request", title: asked.model.split("/").at(-1)!, request: { model: asked.model, messages: asked.messages, instructions } });
    return { instructions };
  }

  function onEvent(event: PiEvent) {
    if (isOver) return;
    switch (event.type) {
      case "agent_start":
        runs++;
        if (stopping.signal.aborted) stopping = new AbortController();
        work();
        break;
      case "message_start": {
        if (event.message.role !== "user") break;
        const { content } = event.message;
        const text = typeof content === "string" ? content : content.map((part) => part.text ?? "").join("");
        const read = waiting.findIndex(({ sent }) => sent === text);
        // Something else is what we told Pi so that it goes on.
        if (read < 0) break;
        noteMessage(waiting.splice(read, 1)[0]!);
        requests = 0;
        break;
      }
      case "message_update":
        if (event.message.role === "assistant" && request) tell.writing(request.id, said(event.message), thought(event.message));
        break;
      case "message_end":
        if (event.message.role === "assistant") answered(event.message);
        break;
      case "tool_execution_start":
        given.set(event.toolCallId, event.args);
        break;
      case "tool_execution_end":
        if (event.isError && !used.has(event.toolCallId) && !stopping.signal.aborted) {
          const result = event.result?.content?.map(({ text }) => text ?? "").join("") ?? "";
          tell.note({ type: "tool", title: event.toolName, tool: { name: event.toolName, arguments: given.get(event.toolCallId) ?? {}, result, failed: true } });
        }
        given.delete(event.toolCallId);
        break;
      case "compaction_start":
        note("The conversation has become long, so Pi sums it up.");
        work();
        break;
      case "compaction_end":
        if (event.errorMessage) note(`Pi could not sum up the conversation: ${event.errorMessage}`);
        void settle();
        break;
      case "agent_end":
        void settle();
        break;
      case "extension_error":
        note(`Something went wrong in the extension of F1 in Pi, at ${event.event}: ${event.error}`);
        break;
    }
  }

  function work() {
    isWorking = true;
    tell.facts({ status: "working" });
  }

  function answered(message: PiAnswer) {
    // It was stopped before the model was asked.
    if (!request && mustRest) return;
    // Without a request that was told about, the model was never asked.
    const entry = request ?? tell.begin({ type: "request", title: (candidates[place] ?? "").split("/").at(-1)!, request: { model: candidates[place] ?? "" } });
    request = undefined;
    const says = said(message).trim();
    const thoughts = thought(message);
    const { input, output, cacheRead, cacheWrite } = message.usage;
    const tokensIn = input + cacheRead + cacheWrite;
    failure = message.stopReason === "error" ? whyFailed(message.errorMessage ?? "", settings) : message.stopReason === "length" ? "The answer of the model was too long and was cut off" : undefined;
    const error = message.stopReason === "aborted" ? "Interrupted" : failure;
    Object.assign(entry.request!, { says, ...(thoughts && { thoughts }), ...(tokensIn + output > 0 && { tokensIn, tokensOut: output }), ...(error && { error }) });
    tell.end(entry);
    if (tokensIn + output > 0) {
      tokensUsed += tokensIn + output;
      const { model } = entry.request!;
      tell.facts({ model, tokensUsed, contextUsed: tokensIn + output, contextSize: sizes.get(model) ?? null });
    }
    if (says && !error) tell.note({ type: "message", from: "agent", title: says.slice(0, 200), text: says });
  }

  /** After Pi has stopped working: finds out whether that is the end of it. */
  async function settle() {
    if (!pi) return;
    const run = runs;
    let state: { isStreaming: boolean; isCompacting: boolean; pendingMessageCount: number };
    try {
      // Pi tells that a run has ended a moment before it can begin another.
      do state = (await pi.request({ type: "get_state" })) as typeof state;
      while (state.isStreaming && run === runs && !isOver);
      // Pi goes on by itself, and tells when that has ended.
      if (isOver || run !== runs || state.isCompacting) return;
      const why = failure;
      failure = undefined;
      if (why && !stopping.signal.aborted) {
        const failed = candidates[place]!;
        place = (place + 1) % candidates.length;
        if (candidates.length > 1) await useModel(pi);
        if (isOver) return;
        if (place > 0) {
          note(`${failed} could not be used: ${why}. ${candidates[place]} is used instead.`);
          return prompt(goOn.message);
        }
        noteProblem(why);
      } else if (state.pendingMessageCount > 0 && !mustRest) {
        // They came when the run was already ending.
        return prompt(goOn.message);
      }
      if (run !== runs) return;
      isWorking = false;
      tell.facts({ status: "free" });
    } catch (error) {
      // If Pi has ended, that is told about by itself.
      if (!isOver) console.error(`Pi: ${(error as Error).message}`);
    }
  }

  /** Stops what it does now, and says why. */
  function stop(why: string, tellWhy: (text: string) => void = note) {
    stopping.abort();
    tellWhy(why);
    pi?.request({ type: "abort" }).catch(() => {});
  }

  return {
    send(text, from) {
      const sent = from ? `${from} says: ${text}` : text;
      waiting.push({ text, sent, ...(from !== undefined && { from }) });
      mustRest = false;
      work();
      if (pi) prompt(sent);
    },
    interrupt() {
      if (!isWorking) return;
      mustRest = true;
      if (stopping.signal.aborted) return;
      if (pi) return stop("It was interrupted.");
      // Pi is still starting, so nothing has been read.
      waiting.forEach(noteMessage);
      waiting = [];
      note("It was interrupted.");
      isWorking = false;
      tell.facts({ status: "free" });
    },
    setModels(next) {
      if (next.length === 0) return;
      candidates = next;
      place = 0;
      if (pi) useModel(pi).catch((error: Error) => !isOver && note(`Pi cannot use ${candidates[place]} in this session: ${error.message}`));
    },
    async end() {
      isOver = true;
      stopping.abort();
      await begun;
      await pi?.end();
    },
  };
}

const said = ({ content }: PiAnswer) => content.map((part) => (part.type === "text" ? part.text : "")).join("");
const thought = ({ content }: PiAnswer) => content.map((part) => (part.type === "thinking" ? part.thinking : "")).join("");

/** Pi tells what the program with the models said as a text, with the status first. */
function whyFailed(message: string, settings: ModelSettings): string {
  const [, status, text] = /^(\d{3}):? ?(.*)$/s.exec(message) ?? [];
  if (status) return whyRefused(Number(status), text!, settings);
  return /connection error|fetch failed/i.test(message) ? noAnswer : message || "The model gave no answer";
}
