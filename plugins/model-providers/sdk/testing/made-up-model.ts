/** What the made-up model has been asked. */
export interface Asked {
  readonly model: string;
  readonly messages: readonly { role: string; content: unknown; tool_calls?: { id: string; function: { name: string; arguments: string } }[]; tool_call_id?: string }[];
  readonly tools: readonly string[];
  /** The text of the last message, whoever it is from. */
  readonly last: string;
}

export interface MadeUpAnswer {
  readonly says?: string;
  readonly thoughts?: string;
  readonly uses?: readonly { tool: string; given: Record<string, unknown> }[];
  /** An HTTP status instead of an answer, with `says` as the text. */
  readonly refusal?: number;
  /** Comes after `says`, when it is ready, so that a test sees what happens while the answer is still written. */
  readonly saysLater?: Promise<string>;
  /** Ends in the middle, as when the model runs out of memory. */
  readonly breaksOff?: boolean;
}

/** A program with the interface of OpenAI, as Unsloth has, whose answers are decided by a test. Get it with `startMadeUpModel`. */
export interface MadeUpModel {
  /** What is set as the address, such as `http://localhost:51234/v1`. */
  readonly address: string;
  readonly asked: readonly Asked[];
  /** The keys that have been sent. */
  readonly keys: readonly (string | null)[];
  /** Changes who decides the answers. */
  answerWith(answer: (asked: Asked) => MadeUpAnswer | Promise<MadeUpAnswer>): void;
  /** The list of models is not given before this is finished, as when the program is slow. */
  holdListUntil(ready: Promise<void>): void;
  /** How many requests to a model have been given up by whoever asked. */
  givenUp(): number;
  stop(): Promise<void>;
}

export function startMadeUpModel(answer: (asked: Asked) => MadeUpAnswer | Promise<MadeUpAnswer> = () => ({ says: "Fine." }), { models = ["made-up/model"], port = 0 }: { models?: readonly string[]; port?: number } = {}): MadeUpModel {
  const asked: Asked[] = [];
  const keys: (string | null)[] = [];
  let givenUp = 0;
  let decide = answer;
  let listReady = Promise.resolve();
  const server = Bun.serve({
    port,
    hostname: "127.0.0.1",
    idleTimeout: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      keys.push(request.headers.get("authorization"));
      if (pathname.endsWith("/models")) return listReady.then(() => Response.json({ data: models.map((id, index) => ({ id, loaded: index === 0, context_length: 32_000 })) }));
      const body = (await request.json()) as { model: string; messages: Asked["messages"]; tools?: { function: { name: string } }[] };
      const last = body.messages.at(-1)!.content;
      const one: Asked = { model: body.model, messages: body.messages, tools: (body.tools ?? []).map((tool) => tool.function.name), last: textIn(last) };
      asked.push(one);
      request.signal.addEventListener("abort", () => givenUp++);
      const { says = "", thoughts, uses = [], refusal, breaksOff, saysLater } = await decide(one);
      if (refusal) return Response.json({ error: { message: says } }, { status: refusal });
      const piece = (delta: object, finish: string | null = null) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 0, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
      const parts = [piece({ role: "assistant", content: "" })];
      if (thoughts) parts.push(piece({ reasoning_content: thoughts }));
      for (const word of says.match(/\S+\s*/g) ?? []) parts.push(piece({ content: word }));
      const before = parts.splice(0);
      uses.forEach(({ tool, given }, index) => parts.push(piece({ tool_calls: [{ index, id: `use-${asked.length}-${index}`, type: "function", function: { name: tool, arguments: JSON.stringify(given) } }] })));
      if (!breaksOff) {
        parts.push(piece({}, uses.length > 0 ? "tool_calls" : "stop"));
        const [tokensIn, tokensOut] = [Math.ceil(JSON.stringify(body.messages).length / 4), Math.ceil((says.length + JSON.stringify(uses).length) / 4)];
        parts.push(`data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 0, model: body.model, choices: [], usage: { prompt_tokens: tokensIn, completion_tokens: tokensOut, total_tokens: tokensIn + tokensOut } })}\n\ndata: [DONE]\n\n`);
      }
      async function* all() {
        yield before.join("");
        if (saysLater) yield piece({ content: await saysLater });
        yield parts.join("");
      }
      return new Response(all(), { headers: { "content-type": "text/event-stream" } });
    },
  });
  return { address: `http://127.0.0.1:${server.port}/v1`, asked, keys, answerWith: (next) => void (decide = next), holdListUntil: (ready) => void (listReady = ready), givenUp: () => givenUp, stop: () => server.stop(true) };
}

/** A content can be a text, or a list of parts with texts. */
function textIn(content: unknown): string {
  if (typeof content === "string") return content;
  return Array.isArray(content) ? content.map((part: { text?: string }) => part.text ?? "").join("") : "";
}
