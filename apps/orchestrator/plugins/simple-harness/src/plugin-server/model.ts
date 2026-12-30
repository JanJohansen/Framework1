import { headersOf, noAnswer, whyRefused, type ModelSettings } from "@orchestrator/sdk/models";

/* The conversation with a model, through the interface of OpenAI. */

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

/** Sends the conversation, and calls `onMore` with what has come so far each time that more comes. */
export async function askModel(settings: ModelSettings, model: string, messages: readonly Message[], tools: readonly unknown[], signal: AbortSignal, onMore: (answer: Answer) => void): Promise<Answer> {
  const body = { model, messages, ...(tools.length > 0 && { tools }), stream: true, stream_options: { include_usage: true }, max_tokens: 16_000 };
  const response = await fetch(`${settings.address}/chat/completions`, { method: "POST", headers: headersOf(settings), signal, body: JSON.stringify(body) }).catch((error: Error) => {
    throw signal.aborted ? error : new Error(noAnswer);
  });
  if (!response.ok) throw new Error(whyRefused(response.status, await response.text(), settings));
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
