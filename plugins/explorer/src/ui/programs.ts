import { titleOfObject } from "@f1/sdk";
import type { RequestedPart } from "./used-by.ts";
import type { TrafficRates } from "./traffic.ts";

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * The programs that Programs shows: every plugin server, browser and device that F1 has approved, and what should be running but is
 * not. Plain functions, so that the rules can be tested without the page. A plugin with only UI has no card, since it runs in the
 * browsers, and a client that waits for approval is not shown.
 */

/** What a client is, as F1 says it. */
export type ProgramType = "plugin" | "browser" | "device";

/** What the page knows of one client, from its outputs and the subscriptions to them. */
export interface ClientFacts {
  /** The ID of the client object, such as `client/kitchen`. */
  readonly id: string;
  /** What an administrator calls it. */
  readonly name?: string;
  /** What it says about itself, such as "Windows, Edge" for a browser. */
  readonly description?: string;
  /** Missing until F1 has said, which is only if the client has never connected since F1 started. */
  readonly type?: ProgramType;
  readonly connections?: number;
  readonly waiting?: boolean;
  readonly disabled?: boolean;
  readonly subscriptions: readonly string[];
  readonly requests: readonly RequestedPart[];
  /** The traffic per second that F1 sends for the client, when it has sent one. */
  readonly traffic?: TrafficRates;
}

/** What the page knows of one installed plugin, from its object. */
export interface PluginFacts {
  readonly name: string;
  readonly title: string;
  /** Whether the plugin has a plugin server. Without one, it has no card. */
  readonly hasServer: boolean;
  readonly disabled: boolean;
  /** What is wrong with the plugin, from its output `error`. */
  readonly errors: readonly string[];
}

/** One card of Programs. */
export interface Program {
  /** The ID of the client object, which is what the selection of the page names. */
  readonly id: string;
  /** The title of the plugin if it has one, and otherwise what the client is called everywhere. */
  readonly name: string;
  readonly type: ProgramType;
  readonly isConnected: boolean;
  readonly isDisabled: boolean;
  /** A plugin with a plugin server that should run, is not disabled, and is not connected. It is marked with its errors. */
  readonly isMissing: boolean;
  readonly errors: readonly string[];
  /** How many objects the program owns, which is counted from all objects. */
  readonly ownedCount: number;
  readonly subscriptions: readonly string[];
  readonly requests: readonly RequestedPart[];
  /** The traffic per second, when the program is connected and F1 has sent a rate. */
  readonly traffic?: TrafficRates;
}

/** The cards in their three groups, sorted by name. `hiddenCount` is how many are not connected and hidden by the switch. */
export interface ProgramGroups {
  readonly plugins: Program[];
  readonly browsers: Program[];
  readonly devices: Program[];
  readonly hiddenCount: number;
}

/**
 * The cards of Programs. A program that is not connected is hidden, unless `showsDisconnected` is set, but a plugin that should run
 * and does not is always shown, since that is what the page is for. `ownedCountOf` gives how many objects an owner has.
 */
export function programsOf(
  clients: readonly ClientFacts[],
  plugins: readonly PluginFacts[],
  ownedCountOf: (name: string) => number,
  showsDisconnected: boolean,
): ProgramGroups {
  const pluginByName = new Map(plugins.map((plugin) => [plugin.name, plugin]));
  const programs: Program[] = [];
  const listedNames = new Set<string>();

  for (const client of clients) {
    if (client.waiting === true) continue;
    const name = nameOf(client.id);
    const plugin = pluginByName.get(name);
    const type = client.type ?? "device";
    // A plugin with only UI has no card, even if F1 has a client for it.
    if (type === "plugin" && (plugin === undefined || !plugin.hasServer)) continue;
    listedNames.add(name);
    programs.push(programOf(client, plugin, type, ownedCountOf(name)));
  }

  // A plugin with a server that has never connected is still one that should run.
  for (const plugin of plugins) {
    if (!plugin.hasServer || listedNames.has(plugin.name)) continue;
    programs.push(programOf({ id: `client/${plugin.name}`, subscriptions: [], requests: [] }, plugin, "plugin", ownedCountOf(plugin.name)));
  }

  const shown = programs.filter((program) => program.isConnected || program.isMissing || showsDisconnected);
  const hiddenCount = programs.length - shown.length;
  const byName = (first: Program, second: Program) => compare(first.name, second.name) || compare(first.id, second.id);
  return {
    plugins: shown.filter((program) => program.type === "plugin").sort(byName),
    browsers: shown.filter((program) => program.type === "browser").sort(byName),
    devices: shown.filter((program) => program.type === "device").sort(byName),
    hiddenCount,
  };
}

/** The card of one program. A disabled plugin is disabled whether its object or the client says so. */
function programOf(client: ClientFacts, plugin: PluginFacts | undefined, type: ProgramType, ownedCount: number): Program {
  const isConnected = (client.connections ?? 0) > 0;
  const isDisabled = plugin?.disabled ?? client.disabled ?? false;
  return {
    id: client.id,
    name: plugin?.title ?? nameOf(titleOfObject(client)),
    type,
    isConnected,
    isDisabled,
    isMissing: type === "plugin" && plugin?.hasServer === true && !isDisabled && !isConnected,
    errors: plugin?.errors ?? [],
    ownedCount,
    subscriptions: isConnected ? client.subscriptions : [],
    requests: isConnected ? client.requests : [],
    traffic: isConnected ? client.traffic : undefined,
  };
}

/** What a program is doing, in words, so that colour is not the only thing that shows it. */
export function stateTextOf({ isMissing, isDisabled, isConnected }: Program): string {
  if (isMissing) return "should be running, but is not";
  if (isDisabled) return "disabled";
  return isConnected ? "connected" : "not connected";
}

/** The name of the client that an ID of a client object names, such as `kitchen` for `client/kitchen`. */
export function nameOf(clientId: string): string {
  return clientId.startsWith("client/") ? clientId.slice("client/".length) : clientId;
}
