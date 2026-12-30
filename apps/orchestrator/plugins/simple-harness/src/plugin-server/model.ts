import type { ModelSettings } from "./simple-harness.ts";

/* The way to a program that runs models and has the interface of OpenAI, such as Unsloth. */

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface Message {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  reasoning_content?: string;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface Answer {
  says: string;
  thoughts: string;
  calls: ToolCall[];
  tokensIn?: number;
  tokensOut?: number;
  /** Why it ended, such as `length` when it was cut off. */
  reason?: string;
}

export interface KnownModel {
  readonly id: string;
  /** How many tokens there is room for, if the program says so. */
  readonly contextSize?: number;
}

const headersOf = ({ key }: ModelSettings) => ({ "content-type": "application/json", ...(key && { authorization: `Bearer ${key}` }) });

/** Those that can use tools, the loaded one first. */
export async function listModels(settings: ModelSettings): Promise<KnownModel[]> {
  const response = await fetch(`${settings.address}/models`, { headers: headersOf(settings), signal: AbortSignal.timeout(10_000) }).catch(() => {
    throw new Error("The program with the models does not answer. Is it running, and is the address right?");
  });
  if (!response.ok) throw new Error(`The program with the models gave ${response.status} when it was asked for its list`);
  const { data } = (await response.json()) as { data: { id: string; loaded?: boolean; context_length?: number; max_context_length?: number; capabilities?: { tools?: boolean } }[] };
  return data
    .filter(({ capabilities }) => capabilities?.tools !== false)
    .sort((first, second) => Number(second.loaded ?? false) - Number(first.loaded ?? false))
    .map(({ id, context_length, max_context_length }) => ({ id, contextSize: context_length ?? max_context_length }));
}

/** Sends the conversation, and calls `onMore` with what has come so far each time that more comes. */
export async function askModel(settings: ModelSettings, model: string, messages: readonly Message[], tools: readonly unknown[], signal: AbortSignal, onMore: (answer: Answer) => void): Promise<Answer> {
  const body = { model, messages, ...(tools.length > 0 && { tools }), stream: true, stream_options: { include_usage: true }, max_tokens: 16_000 };
  const response = await fetch(`${settings.address}/chat/completions`, { method: "POST", headers: headersOf(settings), signal, body: JSON.stringify(body) }).catch((error: Error) => {
    if (signal.aborted) throw error;
    throw new Error("The program with the models does not answer. Is it running, and is the address right?");
  });
  if (!response.ok) throw new Error(whyRefused(response.status, messageIn(await response.text()), settings));
  const answer: Answer = { says: "", thoughts: "", calls: [] };
  const decoder = new TextDecoder();
  let rest = "";
  for await (const piece of response.body! as unknown as AsyncIterable<Uint8Array>) {
    rest += decoder.decode(piece, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop()!;
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (data && data !== "[DONE]" && takeIn(answer, JSON.parse(data))) onMore(answer);
    }
  }
  if (!answer.reason) throw new Error("The model stopped in the middle of its answer");
  answer.calls = answer.calls.filter(Boolean);
  return answer;
}

/** Adds a piece of the answer. Tells whether there is more to show. */
function takeIn(answer: Answer, part: any): boolean {
  if (part.error) throw new Error(part.error.message ?? JSON.stringify(part.error));
  if (part.usage) {
    answer.tokensIn = part.usage.prompt_tokens;
    answer.tokensOut = part.usage.completion_tokens;
  }
  const choice = part.choices?.[0];
  if (choice?.finish_reason) answer.reason = choice.finish_reason;
  const delta = choice?.delta;
  if (!delta) return false;
  answer.says += delta.content ?? "";
  answer.thoughts += delta.reasoning_content ?? delta.reasoning ?? "";
  for (const call of delta.tool_calls ?? []) {
    const known = (answer.calls[call.index ?? 0] ??= { id: call.id || crypto.randomUUID(), type: "function", function: { name: "", arguments: "" } });
    known.function.name += call.function?.name ?? "";
    known.function.arguments += call.function?.arguments ?? "";
  }
  return true;
}

/** Unsloth keeps to the loaded model for whoever has no key, and says so in its own words. */
function whyRefused(status: number, text: string, { key }: ModelSettings): string {
  if (status === 401 || status === 403) return `The program with the models refused the key (${status}). Set it in Admin, under Configuration`;
  if (status === 404 && !key && /not loaded/i.test(text)) return "The model is not loaded, and the program only loads another one for a request with a key. Set it in Admin, under Configuration, or load the model yourself";
  return `The model gave ${status}: ${text}`;
}

/** Such an answer is often JSON with a message for people. */
function messageIn(text: string): string {
  try {
    const { error } = JSON.parse(text) as { error?: { message?: string } | string };
    return ((typeof error === "string" ? error : error?.message) ?? text).slice(0, 500);
  } catch {
    return text.slice(0, 500);
  }
}
