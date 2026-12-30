import type { Client } from "@f1/sdk";
import { agent, harness, harnessType, type Mode, type Question, type SessionStart } from "@orchestrator/sdk";

/** A harness without programs or models. The test says what its agents do. */
export interface MadeUpHarness {
  /** What the orchestrator has asked for, such as `create member-1`, in order. */
  readonly asked: { call: string; given: Record<string, any> }[];
  /** The calls with this name. */
  given(call: string): Record<string, any>[];
  /** Changes what an agent says about itself. */
  set(key: string, outputs: Record<string, unknown>): void;
  ask(key: string, question: Partial<Question> & { id: string }): void;
  keys(): string[];
}

export function startMadeUpHarness(f1: Client): MadeUpHarness {
  const asked: MadeUpHarness["asked"] = [];
  const agents = new Map<string, { patch(outputs: Record<string, unknown>): void }>();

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
    const object: { readonly id: string; patch(changes: any): void; remove(): void } = f1.announce(`agent/${key}`, {
      type: [agent],
      name,
      outputs: { status: { value: "free" }, mode: { value: mode }, allowedCommands: { value: [] } },
      onCall: {
        startSession({ start }) {
          const { session, allowedCommands } = start as SessionStart;
          note("startSession", start as object);
          patch({ session, allowedCommands: [...allowedCommands], status: "working" });
        },
        send: (given) => note("send", given),
        interrupt: () => note("interrupt"),
        stop: () => (note("stop"), patch({ status: "free" })),
        setMode: (given) => (note("setMode", given), patch({ mode: given.mode })),
        setModels: (given) => note("setModels", given),
        setAllowedCommands: (given) => (note("setAllowedCommands", given), patch({ allowedCommands: [...given.commands] })),
        answer: (given) => (note("answer", given), patch({ question: null, status: "working" })),
        entriesAfter: () => ({ entries: [] }),
      },
    });
    agents.set(key, { patch });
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
    ask: (key, question) => agents.get(key)!.patch({ status: "waiting", question: { text: "It wants to run a command.", detail: "bun run build", command: "bun run build", choices: ["yes", "always", "no"], ...question } }),
    keys: () => [...agents.keys()],
  };
}
