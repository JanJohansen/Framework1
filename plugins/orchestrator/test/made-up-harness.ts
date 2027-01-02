import type { Client } from "@f1/sdk";
import { agent, harness, harnessType, type Entry, type Mode, toolsObject, type Question, type SessionStart, type ToolAnswer } from "@f1/orchestrator-sdk";

/** A harness without programs or models. The test says what its agents do. */
export interface MadeUpHarness {
  /** What the orchestrator has asked for, such as `create member-1`, in order. */
  readonly asked: { call: string; given: Record<string, any> }[];
  /** The calls with this name. */
  given(call: string): Record<string, any>[];
  /** Changes what an agent says about itself. */
  set(key: string, outputs: Record<string, unknown>): void;
  /** The agent tells about something that has happened in its session. */
  tell(key: string, entry: Entry, session: string): void;
  /** The agent says something and is finished. */
  says(key: string, text: string): void;
  /** The agent uses a tool of F1. */
  use(key: string, tool: string, given?: object): Promise<ToolAnswer>;
  ask(key: string, question: Partial<Question> & { id: string }): void;
  keys(): string[];
}

export function startMadeUpHarness(f1: Client): MadeUpHarness {
  const asked: MadeUpHarness["asked"] = [];
  const agents = new Map<string, { patch(outputs: Record<string, unknown>): void; emit(entry: object): void }>();
  let told = 0;
  const kept = new Map<string, { entry: Entry; session: string; number: number }[]>();

  function create(key: string, name: string, mode: Mode) {
    const note = (call: string, given: object = {}) => void asked.push({ call, given: { key, ...given } });
    const patch = (outputs: Record<string, unknown>): void => object.patch({ outputs: Object.fromEntries(Object.entries(outputs).map(([name, value]) => [name, { value }])) as any });
    const instance = f1.announce(`harness/${key}`, {
      type: [harness],
      name: `Made up, of ${name}`,
      outputs: { running: { value: true } },
      onCall: {
        restart: () => (note("restart"), patch({ status: "free", session: null })),
        end() {
          note("end");
          agents.delete(key);
          object.remove();
          instance.remove();
        },
      },
    });
    const object: { readonly id: string; patch(changes: any): void; emit(name: "entry", value: any): void; remove(): void } = f1.announce(`agent/${key}`, {
      type: [agent],
      name,
      outputs: { status: { value: "free" }, mode: { value: mode }, allowedCommands: { value: [] } },
      onCall: {
        startSession({ start }) {
          const { session, allowedCommands } = start as SessionStart;
          note("startSession", start as object);
          patch({ session, allowedCommands: [...allowedCommands], tokensUsed: null, status: "working" });
        },
        send: (given) => (note("send", given), patch({ status: "working", problem: null })),
        interrupt: () => (note("interrupt"), patch({ status: "free", question: null })),
        stop: () => (note("stop"), patch({ status: "free" })),
        setMode: (given) => (note("setMode", given), patch({ mode: given.mode })),
        setModels: (given) => note("setModels", given),
        setAllowedCommands: (given) => (note("setAllowedCommands", given), patch({ allowedCommands: [...given.commands] })),
        answer: (given) => (note("answer", given), patch({ question: null, status: "working" })),
        entriesAfter: ({ number: after }) => ({ entries: (kept.get(key) ?? []).filter(({ number }) => number > after).map(({ entry, ...more }) => ({ ...entry, ...more })) }),
      },
    });
    agents.set(key, { patch, emit: (entry) => object.emit("entry", entry) });
    return object.id;
  }

  f1.announce("type", {
    type: [harnessType],
    name: "Made up",
    outputs: { usable: { value: true }, models: { value: ["made-up/model"] } },
    onCall: {
      create({ key, name, models, mode }) {
        asked.push({ call: "create", given: { key, name, models, mode } });
        if (agents.has(key)) throw new Error("It is there already");
        return create(key, name, mode);
      },
      look: () => {},
    },
  });
  return {
    asked,
    given: (call) => asked.filter((each) => each.call === call).map(({ given }) => given),
    set: (key, outputs) => agents.get(key)!.patch(outputs),
    tell(key, entry, session) {
      const number = ++told;
      kept.set(key, [...(kept.get(key) ?? []), { entry, session, number }]);
      agents.get(key)!.emit({ ...entry, session, number });
    },
    says(key, text) {
      const at = Date.now();
      this.tell(key, { id: `said-${told + 1}`, type: "message", from: "agent", title: text, text, start: at, end: at }, this.given("startSession").findLast((given) => given.key === key)!.session);
      this.set(key, { status: "free" });
    },
    use: (key, tool, given = {}) => f1.call(`${toolsObject}:calls.use`, { agent: `${f1.name}/agent/${key}`, tool, given }) as Promise<ToolAnswer>,
    ask: (key, question) => agents.get(key)!.patch({ status: "waiting", question: { text: "It wants to run a command.", detail: "bun run build", command: "bun run build", choices: ["yes", "always", "no"], ...question } }),
    keys: () => [...agents.keys()],
  };
}
