import { notificationLevels } from "@f1/sdk";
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
/** Which objects to look for. All that is given must fit, and a list means any of them. */
interface ObjectSearch {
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
interface FoundPort {
  /** Missing for an event, for a call, and until there is one. */
  readonly value?: any;
  /** When it got the value, in milliseconds since 1970 in UTC. */
  readonly ts?: number;
  readonly name?: string;
  readonly description?: string;
  readonly portType?: "state" | "event";
  /** Such as "number@1". */
  readonly valueType?: string;
  /** Such as "%". */
  readonly unit?: string;
}
/** An object in Framework1, as it is right now. It cannot be changed. */
interface FoundObject {
  /** What tells it from all others, such as "home-assistant/device/front_door". It stays when the object is renamed. */
  readonly id: string;
  readonly type: readonly string[];
  /** What people call it. */
  readonly name: string;
  readonly description?: string;
  readonly owner: string;
  readonly online: boolean;
  readonly tags: Readonly<Record<string, readonly string[]>>;
  readonly userTags: Readonly<Record<string, readonly string[]>>;
  readonly config: Readonly<Record<string, any>>;
  readonly inputs: Readonly<Record<string, FoundPort>>;
  readonly outputs: Readonly<Record<string, FoundPort>>;
  readonly calls: Readonly<Record<string, FoundPort>>;
}
interface Following {
  /** Finished when the function has run for everything that there is now. */
  readonly ready: Promise<void>;
  /** It stops by itself when the flow does. */
  stop(): void;
}
/** Finds and follows any objects in Framework1. It only reads: what the script controls goes through its outputs. */
declare const objects: {
  /** Finds the objects that fit right now. An ID by itself finds that object. */
  find(search: ObjectSearch | string): Promise<FoundObject[]>;
  /**
   * Runs the function for each object that fits, for each new one, and each time one changes. \`before\` is how it was, and is missing the first time.
   * \`onGone\` gets an object that is gone or does not fit any more.
   */
  follow(search: ObjectSearch | string, onChange: (object: FoundObject, before?: FoundObject) => unknown, onGone?: (object: FoundObject) => unknown): Following;
  /**
   * Follows one property or port of one object by its address, such as "hue/lamp-3:outputs.on.value" or "hue/lamp-3:name", and runs the function with what
   * is there now and each time it changes. For an event, such as "hue/switch-1:outputs.pressed", it runs each time with what the event carries.
   */
  followValue(address: string, onValue: (value: any) => unknown): Following;
};
interface Notification {
  title: string;
  text?: string;
  /** "information" if it is left out. */
  level?: ${notificationLevels.map(({ value }) => `"${value}"`).join(" | ")};
  /** Everybody if it is left out. */
  to?: readonly ("role:administrator" | "role:everybody")[];
  /** The ID of the object that it is about. */
  about?: string;
  /** A place in Framework1 that it leads to, such as "#/admin". */
  leadsTo?: string;
}
/** Tells people something, on every page of Framework1 that is open. */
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
