import type { Client, OwnedObject } from "@f1/sdk";
import type { Abilities, Entry, Mode, SessionStart, ToolAnswer } from "./entries.ts";
import { linesIn, type Facts, type FromProgram, type ToProgram } from "./program-messages.ts";
import { agent, harness, harnessType, orchestratorName, toolsObject } from "./shared-types.ts";

/** What there is to use now. `problem` says why there is nothing. */
export interface Found {
  readonly models: readonly string[];
  readonly problem?: string;
}

export interface HarnessOptions {
  readonly title: string;
  readonly description: string;
  /** The path of the program that is started for each agent, made with `runProgram`. */
  readonly program: string;
  readonly abilities: Abilities;
  /** Finds out what can be used, with the settings as they are now. */
  look(): Promise<Found>;
  /** Done first when somebody asks it to look again. */
  beforeLook?(): Promise<void>;
  /** What the programs need to know, such as an address. It is never told to anybody else. */
  settings(): Record<string, unknown>;
}

/** What is running. */
export interface ServedHarness {
  /** Looks again, and tells the programs the new settings. */
  settingsChanged(): Promise<void>;
  /** Finished when no program is left. */
  stop(): Promise<void>;
}

/** How long a program gets to end by itself, in milliseconds. */
const endWithin = 5000;

/**
 * Makes a plugin into a harness. It announces the harness type, and starts a program for each agent that the orchestrator asks for, which it keeps the two objects of up to
 * date. One program that crashes does not disturb the others: its agent is then stopped, and can be started again. What is special about a harness is in its program.
 */
export function serveHarness(f1: Client, options: HarnessOptions): ServedHarness {
  const running = new Map<string, RunningAgent>();
  let looking = 0;

  const type = f1.announce("type", {
    type: [harnessType],
    name: options.title,
    description: options.description,
    outputs: { usable: { value: false }, models: { value: [] }, abilities: { value: options.abilities } },
    onCall: {
      create(given, { from }) {
        requireOrchestrator(from);
        if (!/^[a-z0-9][a-z0-9-]*$/.test(given.key)) throw new Error("The key has only small letters, digits and -");
        if (running.has(given.key)) throw new Error(`There is an agent with the key ${given.key} already`);
        const made = startAgent(f1, options, { ...given, onEnd: () => running.delete(given.key) });
        running.set(given.key, made);
        return made.id;
      },
      async look() {
        await options.beforeLook?.();
        await look();
      },
    },
  });

  async function look() {
    const number = ++looking;
    const found = await options.look().catch((error: Error): Found => ({ models: [], problem: error.message }));
    // Another look has begun meanwhile, perhaps with other settings.
    if (number !== looking) return;
    type.patch({ outputs: { usable: { value: found.problem === undefined }, problem: { value: found.problem ?? null }, models: { value: [...found.models] } } });
  }
  void look();

  return {
    async settingsChanged() {
      for (const each of running.values()) each.tell({ op: "settings", settings: options.settings() });
      await look();
    },
    async stop() {
      await Promise.all([...running.values()].map((each) => each.end()));
    },
  };
}

function requireOrchestrator(from: string | undefined): void {
  if (from !== orchestratorName) throw new Error("Only the orchestrator controls agents, since whoever does can let commands run on the computer");
}

interface RunningAgent {
  /** That of the agent instance. */
  readonly id: string;
  tell(message: ToProgram): void;
  end(): Promise<void>;
}

/** The two objects of one agent, and its program. */
function startAgent(f1: Client, { title, program, settings }: HarnessOptions, given: { key: string; name: string; models: readonly string[]; mode: Mode; onEnd(): void }): RunningAgent {
  let { mode, models } = given;
  let allowed: readonly string[] = [];
  let session = "";
  /** Whether the session can be told more. */
  let isOpen = false;
  let isEnding = false;
  let process: Bun.Subprocess<"pipe", "pipe", "pipe"> | undefined;
  /** The entries of the present session as they were last told, and the number of each. */
  let told = new Map<string, { number: number; entry: Entry }>();
  let number = 0;

  const instance = f1.announce(`harness/${given.key}`, {
    type: [harness],
    name: `${title} of ${given.name}`,
    tags: { agent: [`${f1.name}/agent/${given.key}`] },
    outputs: { running: { value: false } },
    onCall: {
      async restart(_, { from }) {
        requireOrchestrator(from);
        await endProgram();
        startProgram();
      },
      async end(_, { from }) {
        requireOrchestrator(from);
        await end();
      },
    },
  });
  const object = f1.announce(`agent/${given.key}`, {
    type: [agent],
    // Lists would otherwise have two objects with the same name.
    name: `${given.name} in ${title}`,
    outputs: { status: { value: "stopped" }, mode: { value: mode }, allowedCommands: { value: [] } },
    onCall: {
      startSession: ({ start }, { from }) => {
        requireOrchestrator(from);
        const wanted = start as SessionStart;
        session = wanted.session;
        isOpen = true;
        allowed = wanted.allowedCommands;
        told = new Map();
        object.patch({ outputs: { session: { value: session }, allowedCommands: { value: [...allowed] }, tokensUsed: { value: null }, contextUsed: { value: null }, doing: { value: null }, problem: { value: null }, status: { value: "working" } } });
        tell({ op: "start", start: wanted });
      },
      send: ({ text, from: sender }, { from }) => {
        asked(from, { op: "send", text, ...(sender !== undefined && { from: sender }) });
        // Said at once, so that whoever sent it does not take the agent for one that has finished.
        if (isOpen) object.patch({ outputs: { status: { value: "working" }, problem: { value: null } } });
      },
      interrupt: (_, { from }) => asked(from, { op: "interrupt" }),
      stop: (_, { from }) => {
        asked(from, { op: "stop" });
        isOpen = false;
      },
      setMode: ({ mode: wanted }, { from }) => {
        requireOrchestrator(from);
        mode = wanted;
        object.patch({ outputs: { mode: { value: mode } } });
        if (process) tell({ op: "mode", mode });
      },
      setModels: ({ models: wanted }, { from }) => {
        requireOrchestrator(from);
        models = wanted;
        if (process) tell({ op: "models", models });
      },
      setAllowedCommands: ({ commands }, { from }) => {
        requireOrchestrator(from);
        allowed = commands;
        object.patch({ outputs: { allowedCommands: { value: [...allowed] } } });
        if (process) tell({ op: "allowed", commands });
      },
      answer: ({ question, choice, comment }, { from }) => asked(from, { op: "answer", question, choice, ...(comment !== undefined && { comment }) }),
      entriesAfter: ({ number: after }, { from }) => {
        requireOrchestrator(from);
        return { entries: [...told.values()].filter((each) => each.number > after).map(({ number, entry }) => ({ ...entry, number, session })) };
      },
    },
  });

  function asked(from: string | undefined, message: ToProgram) {
    requireOrchestrator(from);
    tell(message);
  }

  function tell(message: ToProgram) {
    if (!process) throw new Error("Its program does not run. Start the harness again");
    process.stdin.write(`${JSON.stringify(message)}\n`);
    process.stdin.flush();
  }

  function startProgram() {
    isEnding = isOpen = false;
    const started = (process = Bun.spawn([globalThis.process.execPath, program], { stdin: "pipe", stdout: "pipe", stderr: "pipe", windowsHide: true, env: withoutSecrets(globalThis.process.env) }));
    tell({ op: "settings", settings: settings() });
    tell({ op: "models", models });
    tell({ op: "mode", mode });
    tell({ op: "allowed", commands: allowed });
    instance.patch({ outputs: { running: { value: true }, problem: { value: null }, processId: { value: started.pid } } });
    // The new program knows nothing about the session before.
    object.patch({ outputs: { status: { value: "free" }, session: { value: null }, tokensUsed: { value: null }, contextUsed: { value: null } } });
    const errors = new Response(started.stderr).text();
    void follow(started, errors);
  }

  /** Until the program has ended. */
  async function follow(started: Bun.Subprocess<"pipe", "pipe", "pipe">, errors: Promise<string>) {
    for await (const line of linesIn(started.stdout as unknown as AsyncIterable<Uint8Array>)) {
      let message: FromProgram;
      try {
        message = JSON.parse(line) as FromProgram;
      } catch {
        // Something in the program has written to its output, which is no reason to lose the agent.
        console.error(`${given.name}: ${line.slice(0, 500)}`);
        continue;
      }
      receive(message);
    }
    const code = await started.exited;
    if (process !== started) return;
    process = undefined;
    for (const { entry } of told.values()) if (entry.end === undefined) keep({ ...entry, end: Date.now() });
    object.patch({ outputs: { status: { value: "stopped" }, question: { value: null } } });
    const reason = isEnding ? undefined : `Its program has stopped (exit code ${code}). ${(await errors).trim().slice(-500)}`.trim();
    if (reason) console.error(`${given.name}: ${reason}`);
    instance.patch({ outputs: { running: { value: false }, problem: { value: reason ?? null }, processId: { value: null } } });
  }

  function receive(message: FromProgram) {
    if (message.op === "entry") keep(message.entry);
    else if (message.op === "writing") object.emit("writing", message.writing);
    else if (message.op === "facts") showFacts(object, message.facts, (commands) => (allowed = commands));
    else void use(message);
  }

  function keep(entry: Entry) {
    told.set(entry.id, { number: ++number, entry });
    object.emit("entry", { ...entry, number, session });
    object.patch({ outputs: { doing: { value: entry.title.slice(0, 200) } } });
  }

  async function use({ use, tool, given: args }: Extract<FromProgram, { op: "use" }>) {
    const answer = await f1.call(`${toolsObject}:calls.use`, { agent: object.id, tool, given: args }).then(
      (answer) => answer as ToolAnswer,
      (error: Error): ToolAnswer => ({ text: error.message, failed: true }),
    );
    // The program can have ended meanwhile.
    if (process) tell({ op: "used", use, answer });
  }

  /** The program ends when its input does. One that hangs is stopped. */
  async function endProgram() {
    const last = process;
    if (!last) return;
    isEnding = true;
    last.stdin.end();
    const timer = setTimeout(() => last.kill("SIGKILL"), endWithin);
    await last.exited;
    clearTimeout(timer);
  }

  async function end() {
    await endProgram();
    object.remove();
    instance.remove();
    given.onEnd();
  }

  startProgram();
  return {
    id: object.id,
    tell: (message) => {
      if (process) tell(message);
    },
    end,
  };
}

type AgentObject = OwnedObject<readonly [typeof agent]>;

function showFacts(object: AgentObject, facts: Facts, allow: (commands: readonly string[]) => void): void {
  const { status, problem, model, contextUsed, contextSize, tokensUsed, allowedCommands, question } = facts;
  if (allowedCommands) allow(allowedCommands);
  object.patch({
    outputs: {
      ...(status && { status: { value: status } }),
      ...((problem !== undefined || status === "working") && { problem: { value: problem ?? null } }),
      ...(model !== undefined && { model: { value: model } }),
      ...(contextUsed !== undefined && { contextUsed: { value: contextUsed } }),
      ...(contextSize !== undefined && { contextSize: { value: contextSize } }),
      ...(tokensUsed !== undefined && { tokensUsed: { value: tokensUsed } }),
      ...(allowedCommands && { allowedCommands: { value: [...allowedCommands] } }),
      ...(question !== undefined && { question: { value: question } }),
    },
  });
}

/** What the program of an agent sees of the environment. The plugin's own secret for F1 is not in it. */
function withoutSecrets(environment: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(Object.entries(environment).filter((pair): pair is [string, string] => pair[1] !== undefined && !/^F1_|KEY$|TOKEN$|SECRET|PASSWORD/i.test(pair[0])));
}
