/**
 * The simple harness: one agent and its loop. It sends the conversation to the model, runs the tools that the model asks for, and sends the results, until the
 * model asks for none. Make one with a folder, listen with `onEntry` and `onFacts`, and give it work with `send`.
 */
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { askModel, type Message, type ToolCall } from "./model.ts";
import { toolDescriptions, wishOf } from "./tools.ts";
import type { Choice, Entry, Facts, Mode } from "./src/types.ts";

/** After so many requests for one message, a person must say that it may go on. */
const mostRequests = 40;
const instructions = (folder: string, mode: Mode) => `You are Developer 1, a careful software developer. You work on the project in the folder ${folder} on Windows.
Use your tools to look at the files before you change them, and run the tests after a change. Do only what you are asked for. Never say that something works unless you have seen it.
Some tools must be allowed by a person. If the answer is no, do not try to reach the same in another way: do something else or explain what you need.
The mode is ${mode}. ${mode === "Plan" ? "Explore, and then present a plan. Nothing can be edited." : ""}
When you are done, say shortly what you did and how you know that it works.`;

export class Harness {
  entries: Entry[] = [];
  readonly facts: Facts;
  onEntry: (entry: Entry) => void = () => {};
  onFacts: () => void = () => {};
  private conversation: Message[] = [];
  private waiting: string[] = [];
  private running?: AbortController;
  private question?: { entry: Entry; answered: (choice: Choice, comment?: string) => void };
  private logFile = "";

  constructor(folder: string, model: string, models: string[]) {
    this.facts = { folder, status: "Free", mode: "Manual", model, models, allowed: [] };
    this.newSession();
  }

  /** Forgets the conversation. The commands on the list stay. */
  newSession() {
    this.interrupt();
    this.entries = [];
    this.conversation = [];
    this.waiting = [];
    const folder = join(import.meta.dir, "log");
    mkdirSync(folder, { recursive: true });
    this.logFile = join(folder, `${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`);
  }

  /** Gives it work, or tells it something while it works, which it reads when the tools that run now are done. */
  send(text: string) {
    this.waiting.push(text);
    if (!this.running) void this.work();
  }
  setMode(mode: Mode) { this.facts.mode = mode; this.note(`Mode is now ${mode}`); this.onFacts(); }
  setModel(model: string) { this.facts.model = model; this.note(`Model is now ${model}`); this.onFacts(); }
  removeAllowed(command: string) { this.facts.allowed = this.facts.allowed.filter((other) => other !== command); this.onFacts(); }
  interrupt() { this.running?.abort(); }
  answer(id: string, choice: Choice, comment?: string) {
    if (this.question?.entry.id === id && this.question.entry.question!.choices.includes(choice)) this.question.answered(choice, comment);
  }

  private begin(entry: Omit<Entry, "id" | "start">): Entry {
    const begun = { ...entry, id: crypto.randomUUID().slice(0, 8), start: Date.now() };
    this.entries.push(begun);
    this.onEntry(begun);
    return begun;
  }
  private finish(entry: Entry) {
    entry.end = Date.now();
    appendFileSync(this.logFile, `${JSON.stringify(entry)}\n`);
    // It can belong to a session that has been left.
    if (this.entries.includes(entry)) this.onEntry(entry);
  }
  private note(text: string) { this.finish(this.begin({ type: "message", from: "harness", title: text, text })); }
  private setStatus(status: Facts["status"]) { this.facts.status = status; this.onFacts(); }

  private async work() {
    const running = (this.running = new AbortController());
    const { conversation, waiting } = this;
    this.setStatus("Working");
    try {
      for (let requests = 0; ; requests++) {
        for (const text of waiting.splice(0)) {
          this.finish(this.begin({ type: "message", from: "person", title: text, text }));
          conversation.push({ role: "user", content: text });
          requests = 0;
        }
        if (requests >= mostRequests) return this.note(`It stopped after ${mostRequests} requests to the model. Write to it if it may go on.`);
        const calls = await this.ask(conversation, running.signal);
        for (const [index, call] of calls.entries()) {
          try {
            conversation.push({ role: "tool", tool_call_id: call.id, content: await this.use(call, running.signal) });
          } catch (error) {
            // Each tool that was asked for must have a result, or the model does not understand the conversation.
            for (const { id } of calls.slice(index)) conversation.push({ role: "tool", tool_call_id: id, content: "The person interrupted before this was done." });
            throw error;
          }
        }
        if (!calls.length && !waiting.length) return;
      }
    } catch (error) {
      if (this.conversation === conversation) this.note(running.signal.aborted ? "You interrupted it." : `It stopped, since something went wrong: ${(error as Error).message}`);
    } finally {
      if (this.running === running) this.running = undefined;
      if (!this.running) this.setStatus("Free");
      if (!this.running && this.waiting.length) void this.work();
    }
  }

  private async ask(conversation: Message[], signal: AbortSignal): Promise<ToolCall[]> {
    const system = instructions(this.facts.folder, this.facts.mode);
    const request = { model: this.facts.model, messages: conversation.length + 1, instructions: system, thoughts: "", says: "" } as NonNullable<Entry["request"]>;
    const entry = this.begin({ type: "request", title: this.facts.model.split("/").at(-1)!, request });
    let shownAt = 0;
    try {
      const answer = await askModel(request.model, [{ role: "system", content: system }, ...conversation], toolDescriptions, signal, ({ says, thoughts }) => {
        Object.assign(request, { says, thoughts });
        if (Date.now() - shownAt > 100) { shownAt = Date.now(); this.onEntry(entry); }
      });
      Object.assign(request, { says: answer.says, thoughts: answer.thoughts, tokensIn: answer.tokensIn, tokensOut: answer.tokensOut });
      if (answer.reason === "length") throw new Error("The answer of the model was too long and was cut off.");
      conversation.push({ role: "assistant", content: answer.says || null, ...(answer.thoughts && { reasoning_content: answer.thoughts }), ...(answer.calls.length && { tool_calls: answer.calls }) });
      if (answer.says.trim()) this.finish(this.begin({ type: "message", from: "agent", title: answer.says.trim().slice(0, 80), text: answer.says.trim() }));
      return answer.calls;
    } catch (error) {
      request.error = signal.aborted ? "Interrupted" : (error as Error).message;
      throw error;
    } finally {
      this.finish(entry);
    }
  }

  private async use(call: ToolCall, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    let given: Record<string, unknown> = {};
    let problem = "";
    try {
      const parsed = JSON.parse(call.function.arguments || "{}");
      if (parsed && typeof parsed === "object") given = parsed;
      else problem = "The arguments must be an object.";
    } catch { problem = "The arguments are not valid JSON."; }
    const { name } = call.function;
    const { folder, mode, allowed } = this.facts;
    const wish = problem ? undefined : wishOf(name, given, { folder, mode, allowed });
    let because = wish?.decision.because ?? problem;
    let may = wish?.decision.may === "yes";
    if (wish?.decision.may === "ask") {
      const { choice, comment } = await this.askPerson(`${wish.text} ${because}`, wish.detail, wish.command ? ["yes", "always", "no"] : ["yes", "no"], signal);
      may = choice !== "no";
      if (choice === "always" && !allowed.includes(wish.command!)) { this.facts.allowed = [...this.facts.allowed, wish.command!]; this.onFacts(); }
      because = may ? `You said ${choice === "always" ? "always" : "yes"}` : `The person said no.${comment ? ` They wrote: ${comment}` : ""}`;
    }
    const tool: NonNullable<Entry["tool"]> = { name, arguments: given, allowedBy: may ? because : undefined };
    const entry = this.begin({ type: "tool", title: `${name} ${String(given.path ?? given.command ?? given.text ?? "")}`, tool });
    try {
      if (!wish || !may) Object.assign(tool, { result: because, failed: true });
      else {
        const { output, failed } = await wish.run(signal);
        Object.assign(tool, { result: output, failed });
      }
    } catch (error) {
      Object.assign(tool, { result: (error as Error).message, failed: true });
    } finally {
      this.finish(entry);
    }
    signal.throwIfAborted();
    return tool.result!;
  }

  private async askPerson(text: string, detail: string, choices: Choice[], signal: AbortSignal) {
    const question: NonNullable<Entry["question"]> = { text, detail, choices };
    const entry = this.begin({ type: "question", title: detail.split("\n")[0]!, question });
    this.setStatus("Waiting for you");
    try {
      return await new Promise<{ choice: Choice; comment?: string }>((answered, interrupted) => {
        signal.addEventListener("abort", () => interrupted(signal.reason), { once: true });
        this.question = { entry, answered: (choice, comment) => { Object.assign(question, { answer: choice, comment }); answered({ choice, comment }); } };
      });
    } finally {
      this.question = undefined;
      this.finish(entry);
      if (!signal.aborted) this.setStatus("Working");
    }
  }
}
