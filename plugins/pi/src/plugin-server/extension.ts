import { readFileSync } from "node:fs";
import { join } from "node:path";
// Pi loads this file by itself, so it imports nothing that only F1 has. Types are removed when it is loaded.
import type { ToolAnswer } from "@f1/orchestrator-sdk";
import { channel, placeOfAddress, placeOfInstructions, placeOfKey, provider, setupFile, type Asked, type Setup } from "./messages.ts";

/* The few parts of the interface of Pi that are used here. */
interface Context {
  ui: { input(title: string, placeholder: string, options?: { signal?: AbortSignal }): Promise<string | undefined>; setStatus(key: string, text: string): void };
}
interface Payload {
  model: string;
  messages: { role: string; content: unknown }[];
}
interface Pi {
  on(event: "session_start", listener: (event: unknown, context: Context) => void): void;
  on(event: "before_provider_request", listener: (event: { payload: Payload }, context: Context) => Promise<Payload | undefined>): void;
  registerProvider(name: string, settings: object): void;
  registerTool(tool: object): void;
  getActiveTools(): string[];
}

/**
 * The extension that makes Pi an agent of F1. Pi gets the tools of F1 and none of its own, and each use of one is asked of our program, where the guard decides and the
 * tool is carried out. Pi itself does nothing on the computer.
 */
export default function f1(pi: Pi): void {
  const { models, tools } = JSON.parse(readFileSync(join(process.env.PI_CODING_AGENT_DIR!, setupFile), "utf8")) as Setup;

  async function ask<Answer>({ ui }: Context, asked: Asked, signal?: AbortSignal): Promise<Answer> {
    const answer = await ui.input(channel, JSON.stringify(asked), { signal });
    if (answer === undefined) throw new Error("Interrupted");
    return JSON.parse(answer) as Answer;
  }

  /** Pi gives its dialogs only to its listeners. The latest is used for the requests that Pi makes by itself. */
  let latest: Context | undefined;
  sendTo(() => (latest ? ask<Access>(latest, { ask: "access" }) : Promise.resolve({ problem: "The session has not begun" })));
  pi.registerProvider(provider, {
    baseUrl: placeOfAddress,
    apiKey: placeOfKey,
    api: "openai-completions",
    models: models.map(({ id, contextSize }) => ({
      id,
      name: id,
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: contextSize,
      maxTokens: Math.min(32_000, Math.floor(contextSize / 2)),
      compat: { supportsStore: false, supportsDeveloperRole: false, supportsReasoningEffort: false, maxTokensField: "max_tokens" },
    })),
  });

  for (const { name, description, parameters } of tools) {
    pi.registerTool({
      name,
      label: name,
      description,
      parameters,
      // The guard asks a person one question at a time.
      executionMode: "sequential",
      async execute(id: string, given: Record<string, unknown>, signal: AbortSignal | undefined, _: unknown, context: Context) {
        const { text, failed } = await ask<ToolAnswer>(context, { ask: "use", id, tool: name, given }, signal);
        // This is how Pi is told that a tool failed.
        if (failed) throw new Error(text);
        return { content: [{ type: "text", text }], details: undefined };
      },
    });
  }

  pi.on("before_provider_request", async ({ payload }, context) => {
    latest = context;
    const [first, ...rest] = payload.messages;
    // Pi also asks the model to sum up a long conversation, with instructions of its own for that.
    if (first?.role !== "system" || !JSON.stringify(first.content).includes(placeOfInstructions)) return undefined;
    const { instructions } = await ask<{ instructions: string }>(context, { ask: "request", model: payload.model, messages: payload.messages.length });
    return { ...payload, messages: [{ role: "system", content: instructions }, ...rest] };
  });

  // Our program gives Pi nothing to do before it has heard this, and nothing at all if there are other tools than those of F1.
  pi.on("session_start", (_, context) => {
    latest = context;
    context.ui.setStatus(channel, JSON.stringify(pi.getActiveTools()));
  });
}

/** Where the models are, as `ModelAccess` of the model providers. */
interface Access {
  readonly address?: string;
  readonly key?: string;
  readonly problem?: string;
}

/** Each request to a model goes to where the models are now, with the key that is valid now. Both change when the plugin Model providers starts again. */
function sendTo(accessNow: () => Promise<Access>): void {
  const send = globalThis.fetch;
  async function sendThere(input: string | URL | Request, init?: RequestInit): Promise<Response> {
    const request = new Request(input as string, init);
    if (!request.url.startsWith(placeOfAddress)) return send(input as string, init);
    const { address, key, problem } = await accessNow();
    if (!address) return Response.json({ error: { message: problem } }, { status: 400 });
    const headers = new Headers(request.headers);
    headers.set("authorization", `Bearer ${key}`);
    return send(`${address}${request.url.slice(placeOfAddress.length)}`, { method: request.method, headers, body: await request.text(), signal: request.signal });
  }
  globalThis.fetch = Object.assign(sendThere, send);
}
