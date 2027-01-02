import { notificationSeverities } from "@f1/sdk";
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
/** Which objects to find. All that is given must match, and a list means any of them. */
interface F1Query {
  /** Such as "home-assistant/device/front_door". */
  id?: string | readonly string[];
  /** Such as "device". "device@1" is only that version of the type. */
  type?: string | readonly string[];
  /** Such as { room: "kitchen" }. */
  tags?: Readonly<Record<string, string | readonly string[]>>;
  /** The tags that an administrator has given. */
  userTags?: Readonly<Record<string, string | readonly string[]>>;
  /** The client that has the object, such as "home-assistant". */
  owner?: string | readonly string[];
  /** [true, false] finds every object there is. */
  online?: boolean | readonly boolean[];
}
/** An input or output of an object as it is now. Its name, value type and unit are in f1.describe. */
interface F1Port {
  /** Missing for an event, and until there is one. */
  readonly value?: any;
  /** When it got the value, in milliseconds since 1970 in UTC. */
  readonly ts?: number;
}
/** What every match of a query has. */
interface F1Summary {
  /** What tells it from all others, such as "home-assistant/device/front_door". It stays when the object is renamed. */
  readonly id: string;
  readonly type: readonly string[];
  /** What people call it. */
  readonly name?: string;
  readonly owner: string;
  readonly online: boolean;
  readonly tags?: Readonly<Record<string, readonly string[]>>;
  readonly userTags?: Readonly<Record<string, readonly string[]>>;
}
/** What a match also has when it is asked for as a part. */
interface F1Parts {
  readonly description: string | undefined;
  readonly definition: any;
  readonly config: Readonly<Record<string, any>> | undefined;
  readonly inputs: Readonly<Record<string, F1Port>>;
  readonly outputs: Readonly<Record<string, F1Port>>;
  readonly calls: Readonly<Record<string, any>> | undefined;
}
type F1Match<Part extends string> = F1Summary & { readonly [Name in keyof F1Parts as Part extends Name | \`\${Name}.\${string}\` ? Name : never]: F1Parts[Name] };
/** Only what has changed. A part that is gone is null. */
type F1Patch<Data> = Data extends readonly unknown[] ? Data : Data extends object ? { readonly [Key in keyof Data]?: F1Patch<Data[Key]> | null } : Data;
/** A port as the types of an object describe it. */
interface F1PortDescription {
  readonly name?: string;
  readonly description?: string;
  /** Not for a call. */
  readonly portType?: "state" | "event";
  /** Such as "number@1", or { type: "number@1", unit: "%" }. */
  readonly valueType?: any;
}
interface F1Described {
  readonly inputs: Readonly<Record<string, F1PortDescription>>;
  readonly outputs: Readonly<Record<string, F1PortDescription>>;
  readonly calls: Readonly<Record<string, { readonly name?: string; readonly description?: string; readonly arguments?: any; readonly result?: any }>>;
  readonly config: Readonly<Record<string, any>>;
}
interface F1Subscription<Data, Change> {
  /** Always the latest. For a query, all objects that match, by their ID. */
  readonly data: Data;
  /** Finished when what there is now has arrived. */
  readonly ready: Promise<void>;
  /** Runs the function when something has changed, and first with what there is now. An address gives the new value. A query gives a patch: only what has changed, by the ID of the object, and null for one that is gone. */
  onChange(handler: (change: Change) => unknown): void;
  /** Runs the function for each event. Only for the address of an event, such as "hue/switch-1:outputs.pressed". */
  onEvent(handler: (event: { readonly data: any; readonly ts: number; readonly from: string }) => unknown): void;
  /** Runs the function when events have been lost, with how many, because they came too fast. */
  onLost(handler: (count: number) => unknown): void;
  /** It also ends by itself when the flow stops. */
  cancel(): void;
}
/** Which part of what has been recorded. Times are in milliseconds since 1970 in UTC, or a Date. */
type F1HistoryRequest = { readonly from?: number | Date; readonly to?: number | Date; readonly seconds?: number; readonly maxEntries?: number; readonly [option: string]: unknown };
interface F1History {
  readonly from: number;
  readonly to: number;
  readonly entries: readonly { readonly ts: number; readonly value?: any; readonly [part: string]: any }[];
  readonly recording: string;
}
/** Reads any object in Framework1, in the same way as plugins and pages do. It only reads: what the script controls goes through its outputs. */
declare const f1: {
  /** A whole object, such as "hue/lamp-3", or one property or port of it, such as "hue/lamp-3:outputs.on.value". Fails when it is not there. */
  get(address: string): Promise<any>;
  /** What has been recorded of an output, such as "hue/lamp-3:outputs.on". */
  get(address: string, options: { history: F1HistoryRequest }): Promise<F1History>;
  /** The objects that match right now, by their ID. */
  get(query: F1Query): Promise<Readonly<Record<string, F1Summary>>>;
  /** The ports of an object with their names, value types and units, as its types describe them. */
  describe(id: string): Promise<F1Described>;
  /** Subscribes to one object, or to one property or port. */
  subscribe(address: string): F1Subscription<any, any>;
  subscribe(address: string, options: { history: F1HistoryRequest }): F1Subscription<F1History | undefined, F1History | undefined>;
  /** Subscribes to all objects that match, also later ones. Parts are what is wanted of each, such as ["outputs"] or ["outputs.on"]. */
  subscribe<const Part extends string = never>(query: F1Query, parts?: readonly Part[]): F1Subscription<Readonly<Record<string, F1Match<Part>>>, Readonly<Record<string, F1Patch<F1Match<Part>> | null>>>;
};
interface Notification {
  title: string;
  text?: string;
  /** "information" if it is left out. */
  level?: ${notificationSeverities.map(({ value }) => `"${value}"`).join(" | ")};
  /** Everybody if it is left out. Administrators also get what is for developers. */
  to?: readonly ("role:administrator" | "role:developer" | "role:everybody")[];
  /** The ID of the object that it is about. */
  about?: string;
  /** A place in Framework1 that it leads to, such as "#/admin". */
  leadsTo?: string;
}
/** Shows notifications on every page of Framework1 that is open. */
declare const notifications: {
  /**
   * Shows a notification while something is the case, until \`end\` is called with the same key. The same key again changes it and makes no new one. The key is
   * any text that you choose, such as the ID of the object that it is about. Gives the ID of the notification, or \`null\` when nobody is to see it.
   */
  show(key: string, notification: Notification): Promise<string | null>;
  /** Shows a notification about something that has happened, which stays until somebody closes it. */
  show(notification: Notification): Promise<string | null>;
  /** What the key was used for is over. Without a key, everything that this script has going on is. */
  end(key?: string): Promise<void>;
};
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
