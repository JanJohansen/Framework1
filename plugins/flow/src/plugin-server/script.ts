import { problemWithValue, type NotificationGiven } from "@f1/sdk";
import type { FoundObject, ObjectSearch } from "../types/found-objects.ts";
import type { Behaviour, NodeContext } from "./behaviours.ts";

/** What a script can use besides what every node can. */
export interface ScriptContext extends NodeContext {
  log(line: string): void;
}

/** A script that is running. Its address is in the stack of its errors, so that it is known whose they are. */
export interface Script extends Behaviour {
  readonly address: string;
  /** Finished when `setup` is. */
  readonly started: Promise<void>;
}

type Listener = (value: unknown) => unknown;
/** What the code of a user gives back: the two functions that it can have. */
interface Functions {
  readonly setup?: () => unknown;
  readonly cleanup?: () => unknown;
}

/**
 * Runs the code of a script and then its function `setup`, in which the user says what happens later: when an input changes or a call is made. The
 * code is TypeScript. It is loaded as a file of its own, which exists only in memory, since the lines in its errors are then those that the user sees.
 */
export function startScript(context: ScriptContext): Script {
  const { settings, log, setTimeout, f1 } = context;
  const changeListeners = new Map<string, Listener[]>();
  const setListeners = new Map<string, Listener[]>();
  const callListeners = new Map<string, Listener[]>();
  const write = (...parts: unknown[]) => log(parts.map((part) => (typeof part === "string" ? part : Bun.inspect(part))).join(" "));

  // What the code can use, by the names that it has there.
  const given = {
    inputs: portsByName("input", context.ports.inputs, (name) => inputPort(context, name, changeListeners, setListeners)),
    outputs: portsByName("output", context.ports.outputs, (name) => outputPort(context, name)),
    calls: portsByName("call", context.ports.calls, (name) => ({ onCall: listenerFor(callListeners, name, `calls.${name}.onCall`) })),
    log: write,
    console: { ...console, log: write, info: write, warn: write, error: write, debug: write },
    setTimeout: (run: (...given: unknown[]) => unknown, milliseconds = 0, ...arguments_: unknown[]) => setTimeout(() => run(...arguments_), milliseconds),
    setInterval(run: (...given: unknown[]) => unknown, milliseconds = 0, ...arguments_: unknown[]) {
      // One that cannot be started again from within would hide its errors from the node.
      const timer = globalThis.setInterval(() => setTimeout(() => run(...arguments_), 0), milliseconds);
      return timer;
    },
    objects: {
      find: (search: unknown) => f1.find(readSearch(search, "objects.find")),
      follow(search: unknown, onChange: (object: FoundObject, before?: FoundObject) => unknown, onGone?: (object: FoundObject) => unknown) {
        requireFunction(onChange, "objects.follow");
        return f1.follow(readSearch(search, "objects.follow"), onChange, onGone);
      },
      followValue(address: string, onValue: (value: unknown) => unknown) {
        requireFunction(onValue, "objects.followValue");
        return f1.followValue(address, onValue);
      },
    },
    notifications: {
      // With a key, it is about something that goes on. Without one, it is about something that has happened.
      show: (...told: [string, Omit<NotificationGiven, "key">] | [Omit<NotificationGiven, "key">]) => f1.show(typeof told[0] === "string" ? { ...told[1]!, key: told[0] } : told[0]),
      end: (key?: string) => f1.end(key),
    },
    // How scripts were written in the first version.
    on: () => refuse('Write inputs.name.onChange(…) or calls.name.onCall(…) instead of on("name", …)'),
    emit: () => refuse('Write outputs.name.emit(…) instead of emit("name", …)'),
  };

  const code = moduleFrom(settings.code as string, Object.keys(given));
  const address = URL.createObjectURL(new File([code], "script.ts", { type: "text/typescript" }));
  let functionsOfUser: Functions = {};
  async function start() {
    const module = (await import(address)) as { default: (names: typeof given) => Promise<Functions | undefined> };
    functionsOfUser = (await module.default(given)) ?? {};
    if (!functionsOfUser.setup && (settings.code as string).trim() !== "") throw new Error("There must be a function setup(), which runs when the flow starts");
    await functionsOfUser.setup?.();
  }
  const runAll = (listeners: readonly Listener[] | undefined, value: unknown) => (listeners ?? []).map((run) => run(value));
  return {
    address,
    started: start(),
    input: (name, value, before) => Promise.all([...runAll(setListeners.get(name), value), ...(Bun.deepEquals(value, before) ? [] : runAll(changeListeners.get(name), value))]),
    call: (name, { value }) => Promise.all(runAll(callListeners.get(name), value)),
    cleanup: () => functionsOfUser.cleanup?.(),
  };
}

/** The file that the code of a user becomes. The code begins on the first line, so that the numbers of the lines are right. */
function moduleFrom(code: string, names: readonly string[]): string {
  const functions = ["setup", "cleanup"].map((name) => `${name}: typeof ${name} === "function" ? ${name} : undefined`).join(", ");
  // The function inside lets the code have variables with the names of what it is given.
  return `export default ({ ${names.join(", ")} }) => (async function script() { ${code}\nreturn { ${functions} };\n})()`;
}

/** What keeps the code from being read, without running any of it. What goes wrong when it runs is not found, and neither are types that do not fit. */
export function problemsWithCode(code: string): string[] {
  if (code.trim() === "") return [];
  try {
    new Bun.Transpiler({ loader: "ts" }).transformSync(moduleFrom(code, []));
  } catch (error) {
    const mistakes = error instanceof AggregateError ? error.errors : [error];
    return mistakes.map((mistake) => describeError(mistake));
  }
  return /\bsetup\b/.test(code) ? [] : ["There must be a function setup(), which runs when the flow starts"];
}

function refuse(text: string): never {
  throw new Error(text);
}

/** All ports of one part, such as `inputs`. One that is not there is an error with its name, and so is setting a port instead of its value. */
function portsByName(word: "input" | "output" | "call", described: object | undefined, portWith: (name: string) => object): object {
  const ports = new Map(Object.keys(described ?? {}).map((name) => [name, portWith(name)]));
  return new Proxy({} as Record<string, unknown>, {
    get: (_, name) => (typeof name !== "string" ? undefined : (ports.get(name) ?? refuse(`There is no ${word} "${name}"`))),
    set(_, name) {
      if (typeof name === "string" && !ports.has(name)) refuse(`There is no ${word} "${name}"`);
      return refuse(word === "output" ? `Write outputs.${String(name)}.value = … to set the output` : `The ${word} "${String(name)}" cannot be set by the script`);
    },
    has: (_, name) => ports.has(name as string),
    ownKeys: () => [...ports.keys()],
    getOwnPropertyDescriptor: (_, name) => (ports.has(name as string) ? { configurable: true, enumerable: true, value: ports.get(name as string) } : undefined),
  });
}

function requireFunction(run: unknown, written: string) {
  if (typeof run !== "function") refuse(`${written} needs a function`);
}

/** An ID by itself finds that object. */
function readSearch(search: unknown, written: string): ObjectSearch {
  if (typeof search === "string") return { id: search };
  return typeof search === "object" && search !== null ? (search as ObjectSearch) : refuse(`${written} needs an ID, or what to look for, such as { type: "device" }`);
}

function listenerFor(listeners: Map<string, Listener[]>, name: string, written: string): (run: Listener) => void {
  return (run) => {
    requireFunction(run, written);
    listeners.set(name, [...(listeners.get(name) ?? []), run]);
  };
}

function inputPort({ inputs }: ScriptContext, name: string, changeListeners: Map<string, Listener[]>, setListeners: Map<string, Listener[]>): object {
  return {
    get value() {
      return inputs[name];
    },
    set value(_) {
      refuse(`The input "${name}" cannot be set by the script`);
    },
    onChange: listenerFor(changeListeners, name, `inputs.${name}.onChange`),
    onSet: listenerFor(setListeners, name, `inputs.${name}.onSet`),
  };
}

function outputPort({ ports, outputs, set, emit }: ScriptContext, name: string): object {
  const { portType, valueType } = ports.outputs![name] as { portType: "state" | "event"; valueType?: Parameters<typeof problemWithValue>[0] };
  const requireFit = (value: unknown) => {
    if (valueType === undefined && value !== undefined) refuse(`The event "${name}" carries nothing, so it cannot be given a value`);
    const problem = problemWithValue(valueType, value);
    if (problem !== undefined) refuse(`"${name}": ${problem}`);
  };
  if (portType === "state") {
    return {
      get value() {
        return outputs[name];
      },
      set value(value) {
        requireFit(value);
        set(name, value);
      },
      emit: () => refuse(`"${name}" is a state. Write outputs.${name}.value = …`),
    };
  }
  const isEvent = () => refuse(name === "log" ? "Write log(…) to write in the log" : `"${name}" is an event. Write outputs.${name}.emit(…)`);
  return {
    get value() {
      return isEvent();
    },
    set value(_) {
      isEvent();
    },
    emit(data?: unknown) {
      if (name === "log") isEvent();
      requireFit(data);
      emit(name, data);
    },
  };
}

/** What a user is told about an error: its text, and the line of the script that it came from, if it is known. */
export function describeError(error: unknown, address?: string): string {
  if (!(error instanceof Error) && !(typeof error === "object" && error !== null && "message" in error)) return String(error);
  const { message, stack, position } = error as { message: string; stack?: string; position?: { line?: number } };
  // A mistake that keeps the code from being read has a position, and an error in code that runs has a stack.
  const inStack = address === undefined ? undefined : stack?.split("\n").find((line) => line.includes(address))?.split(address)[1]?.match(/^:(\d+)/)?.[1];
  const line = position?.line ?? inStack;
  return line === undefined ? message : `Line ${line}: ${message}`;
}
