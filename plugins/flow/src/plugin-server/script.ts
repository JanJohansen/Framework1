import { problemWithValue, type ObjectDefinition } from "@f1/sdk";
import type { Behaviour, NodeContext } from "./behaviours.ts";

/** What a script can use besides what every node can. */
export interface ScriptContext extends NodeContext {
  readonly ports: ObjectDefinition;
  log(line: string): void;
}

/** A script that is running. Its address is in the stack of its errors, so that it is known whose they are. */
export interface Script extends Behaviour {
  readonly address: string;
  /** Finished when the code has run to its end once. */
  readonly started: Promise<void>;
}

/**
 * Runs the code of a script once, and after that the functions that it has given to `on`. The code is TypeScript. It is loaded as a file of its own,
 * which exists only in memory, since the lines in its errors are then those that the user sees.
 */
export function startScript({ settings, inputs, outputs, ports, set, emit, log, setTimeout }: ScriptContext): Script {
  const listeners = new Map<string, ((value: unknown) => unknown)[]>();
  const has = (part: "inputs" | "calls" | "outputs", name: string, portType?: string) => {
    const port = ports[part] && Object.hasOwn(ports[part], name) ? (ports[part] as Record<string, { portType?: string }>)[name] : undefined;
    return port !== undefined && (portType === undefined || port.portType === portType);
  };
  const requireFit = (name: string, value: unknown) => {
    const { valueType } = ports.outputs![name] as { valueType?: Parameters<typeof problemWithValue>[0] };
    if (valueType === undefined && value !== undefined) throw new Error(`The event "${name}" carries nothing, so it cannot be given a value`);
    const problem = problemWithValue(valueType, value);
    if (problem !== undefined) throw new Error(`"${name}": ${problem}`);
  };
  const write = (...parts: unknown[]) => log(parts.map((part) => (typeof part === "string" ? part : Bun.inspect(part))).join(" "));

  // What the code can use, by the names that it has there.
  const given = {
    inputs: new Proxy(inputs, {
      get(_, name) {
        if (typeof name === "string" && !has("inputs", name)) throw new Error(`There is no input "${name}"`);
        return inputs[name as string];
      },
      set(_, name) {
        throw new Error(`The input "${String(name)}" cannot be set by the script`);
      },
    }),
    outputs: new Proxy(outputs, {
      get(_, name) {
        if (typeof name === "string" && !has("outputs", name, "state")) throw new Error(`There is no output "${name}"`);
        return outputs[name as string];
      },
      set(_, name, value) {
        if (!has("outputs", String(name), "state")) throw new Error(`There is no output "${String(name)}"`);
        requireFit(String(name), value);
        set(String(name), value);
        return true;
      },
    }),
    on(name: string, run: (value: unknown) => unknown) {
      if (!has("inputs", name) && !has("calls", name)) throw new Error(`There is no input and no call "${name}"`);
      if (typeof run !== "function") throw new Error(`on("${name}") needs a function`);
      listeners.set(name, [...(listeners.get(name) ?? []), run]);
    },
    emit(name: string, data?: unknown) {
      if (name === "log" || !has("outputs", name, "event")) throw new Error(`There is no event "${name}"`);
      requireFit(name, data);
      emit(name, data);
    },
    log: write,
    console: { ...console, log: write, info: write, warn: write, error: write, debug: write },
    setTimeout: (run: (...given: unknown[]) => unknown, milliseconds = 0, ...arguments_: unknown[]) => setTimeout(() => run(...arguments_), milliseconds),
    setInterval(run: (...given: unknown[]) => unknown, milliseconds = 0, ...arguments_: unknown[]) {
      // One that cannot be started again from within would hide its errors from the node.
      const timer = globalThis.setInterval(() => setTimeout(() => run(...arguments_), 0), milliseconds);
      return timer;
    },
  };

  // The code begins on the first line, so that the numbers of the lines are right.
  const code = `export default async function script({ ${Object.keys(given).join(", ")} }) { ${settings.code as string}\n}`;
  const address = URL.createObjectURL(new File([code], "script.ts", { type: "text/typescript" }));
  const started = import(address).then((module: { default: (names: typeof given) => Promise<void> }) => module.default(given));
  const runAll = (name: string, value: unknown) => Promise.all((listeners.get(name) ?? []).map((run) => run(value)));
  return { address, started, input: runAll, call: (name, { value }) => runAll(name, value) };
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
