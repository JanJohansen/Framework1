import { problemWithPortName, type ScriptPort, type Settings } from "./block-types.ts";

/**
 * How strictly a script is checked, as options for TypeScript. The numbers are those of TypeScript for "the latest" and "always a module", since the names
 * of them are different in the editor. What has no type is not a mistake, because many scripts are written without types.
 */
export const scriptChecks = { target: 99, module: 99, moduleDetection: 3, strict: true, noImplicitAny: false, useUnknownInCatchVariables: false } as const;

const valueTypes: Readonly<Record<string, string>> = { "boolean@1": "boolean", "number@1": "number", "string@1": "string" };

/** Describes to TypeScript what the code of a script with these ports can use. What it is when the script runs is in `script.ts` of the plugin server. */
export function declarationsFor(settings: Settings): string {
  const portsIn = (list: string, typeOf: (carried: string) => string, taken: readonly ScriptPort[] = []) => {
    const ports = (settings[list] ?? []) as readonly ScriptPort[];
    // One with a name that cannot be used is a problem of the node, and would make the whole description unreadable.
    const usable = ports.filter(({ name }, place) => problemWithPortName(name, [...taken, ...ports.slice(0, place)].map((port) => port.name)) === undefined);
    return usable.map(({ name, valueType }) => `  readonly ${name}: ${typeOf(valueType)};`);
  };
  const withValue = (generic: string, without = "") => (valueType: string) => (valueType === "none" ? without : `${generic}<${valueTypes[valueType] ?? "any"}>`);
  const described = {
    inputs: portsIn("inputs", withValue("ScriptInput")),
    outputs: [...portsIn("outputs", withValue("ScriptOutput")), ...portsIn("events", withValue("ScriptEvent", "ScriptEventWithoutValue"), settings.outputs as readonly ScriptPort[])],
    calls: portsIn("calls", withValue("ScriptCall", "ScriptCallWithoutValue")),
  };
  return `${scriptDeclarations}\n${Object.entries(described).map(([name, ports]) => `declare const ${name}: {\n${ports.join("\n")}\n};`).join("\n")}\n`;
}

/** The same for every script. The comments are shown when the user points at something. What belongs to Bun or to a module can be used, but is not checked. */
export const scriptDeclarations = `
interface ScriptInput<Value> {
  /** The latest value, or \`undefined\` until the input has been set. */
  readonly value: Value | undefined;
  /** Runs the function each time the input gets another value. */
  onChange(run: (value: Value) => unknown): void;
  /** Runs the function each time the input is set, also with an unchanged value. */
  onSet(run: (value: Value) => unknown): void;
}
interface ScriptOutput<Value> {
  /** The value of the output. Assign to it to set the output. It persists when the flow starts again. */
  get value(): Value | undefined;
  set value(value: Value);
}
interface ScriptEvent<Value> {
  /** Emits the event with a value. */
  emit(value: Value): void;
}
interface ScriptEventWithoutValue {
  /** Emits the event. */
  emit(): void;
}
interface ScriptCall<Value> {
  /** Runs the function each time the call is made. */
  onCall(run: (value: Value) => unknown): void;
}
interface ScriptCallWithoutValue {
  /** Runs the function each time the call is made. */
  onCall(run: () => unknown): void;
}
interface ScriptTimer { readonly scriptTimer: unique symbol }
interface ScriptResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly statusText: string;
  readonly url: string;
  readonly headers: { get(name: string): string | null; has(name: string): boolean };
  json(): Promise<any>;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}
/** Writes a line in the log of the script. */
declare function log(...parts: unknown[]): void;
declare const console: Readonly<Record<"log" | "info" | "warn" | "error" | "debug", (...parts: unknown[]) => void>>;
/** Runs the function once after a delay in milliseconds. It is cleared when the flow stops. */
declare function setTimeout<Given extends unknown[]>(run: (...given: Given) => unknown, milliseconds?: number, ...given: Given): ScriptTimer;
/** Runs the function at an interval in milliseconds. It is cleared when the flow stops. */
declare function setInterval<Given extends unknown[]>(run: (...given: Given) => unknown, milliseconds?: number, ...given: Given): ScriptTimer;
declare function clearTimeout(timer?: ScriptTimer): void;
declare function clearInterval(timer?: ScriptTimer): void;
declare function queueMicrotask(run: () => void): void;
declare function structuredClone<Value>(value: Value): Value;
/** Makes a request over the network. */
declare function fetch(address: string | { readonly href: string }, options?: { method?: string; headers?: Record<string, string>; body?: any; signal?: any; [option: string]: any }): Promise<ScriptResponse>;
${["Bun", "process", "Buffer", "crypto", "performance", "URL", "URLSearchParams", "Headers", "Request", "Response", "FormData", "Blob", "WebSocket", "AbortController", "AbortSignal", "TextEncoder", "TextDecoder", "atob", "btoa"].map((name) => `declare const ${name}: any;`).join("\n")}
declare module "*";
`;
