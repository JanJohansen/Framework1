/** Speaks with a program that runs models and has the interface of OpenAI, such as Unsloth. */
const address = process.env.MODEL_ADDRESS?.replace(/\/$/, "");
const headers = { "content-type": "application/json", ...(process.env.MODEL_KEY && { authorization: `Bearer ${process.env.MODEL_KEY}` }) };

export interface ToolCall { id: string; type: "function"; function: { name: string; arguments: string } }
export interface Message { role: "system" | "user" | "assistant" | "tool"; content: string | null; reasoning_content?: string; tool_calls?: ToolCall[]; tool_call_id?: string }
export interface Answer { says: string; thoughts: string; calls: ToolCall[]; tokensIn?: number; tokensOut?: number; reason?: string }

function wantedAddress() {
  if (!address) throw new Error("MODEL_ADDRESS is not set. Write it in .env, such as MODEL_ADDRESS=http://localhost:8888/v1");
  return address;
}

/** Those that can use tools, the loaded one first. */
export async function listModels(): Promise<string[]> {
  const response = await fetch(`${wantedAddress()}/models`, { headers, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`The list of models gave ${response.status}`);
  const { data } = (await response.json()) as { data: { id: string; loaded?: boolean; capabilities?: { tools?: boolean } }[] };
  return data.filter(({ capabilities }) => capabilities?.tools !== false).sort((first, second) => Number(second.loaded ?? false) - Number(first.loaded ?? false)).map(({ id }) => id);
}

/** Sends the conversation, and tells what has come so far each time that more comes. */
export async function askModel(model: string, messages: Message[], tools: unknown[], signal: AbortSignal, onMore: (answer: Answer) => void): Promise<Answer> {
  const response = await fetch(`${wantedAddress()}/chat/completions`, { method: "POST", headers, signal, body: JSON.stringify({ model, messages, tools, stream: true, stream_options: { include_usage: true }, max_tokens: 16_000 }) });
  if (!response.ok) throw new Error(`The model gave ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const answer: Answer = { says: "", thoughts: "", calls: [] };
  const decoder = new TextDecoder();
  let rest = "";
  for await (const piece of response.body!) {
    rest += decoder.decode(piece, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop()!;
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data || data === "[DONE]") continue;
      const part = JSON.parse(data);
      if (part.error) throw new Error(part.error.message ?? JSON.stringify(part.error));
      if (part.usage) { answer.tokensIn = part.usage.prompt_tokens; answer.tokensOut = part.usage.completion_tokens; }
      const choice = part.choices?.[0];
      if (choice?.finish_reason) answer.reason = choice.finish_reason;
      const delta = choice?.delta;
      if (!delta) continue;
      answer.says += delta.content ?? "";
      answer.thoughts += delta.reasoning_content ?? delta.reasoning ?? "";
      for (const call of delta.tool_calls ?? []) {
        const known = (answer.calls[call.index ?? 0] ??= { id: call.id || crypto.randomUUID(), type: "function", function: { name: "", arguments: "" } });
        known.function.name += call.function?.name ?? "";
        known.function.arguments += call.function?.arguments ?? "";
      }
      onMore(answer);
    }
  }
  if (!answer.reason) throw new Error("The model stopped in the middle of its answer.");
  answer.calls = answer.calls.filter(Boolean);
  return answer;
}
