import { administratorRole, type Match } from "@f1/sdk";

/** What the lists need to know about each client and plugin. Both types of objects belong to F1. */
export const clientParts = ["description", "outputs.waiting", "outputs.refused", "outputs.role", "outputs.disabled", "outputs.connections", "outputs.lastConnected", "outputs.networkAddress", "outputs.type", "outputs.code"] as const;
export const pluginParts = ["calls", "description", "outputs.disabled", "outputs.error", "outputs.missing", "outputs.version", "outputs.icon", "outputs.instanceOf"] as const;

/** How long the name of a client can be. F1 refuses a longer one. */
export const longestName = 60;

export type ClientMatch = Match<unknown, (typeof clientParts)[number]>;
export type PluginMatch = Match<unknown, (typeof pluginParts)[number]>;

export interface ShownClient {
  readonly id: string;
  /** What the client calls itself, such as `browser-59b8`. No other client has it. */
  readonly name: string;
  /** What an administrator calls it, such as `Kitchen tablet`. */
  readonly givenName?: string;
  /** What it is called on the page. */
  readonly title: string;
  readonly description?: string;
  /** What the device shows while it waits for approval. */
  readonly code?: string;
  /** The ID of its role, such as `role/guest`. */
  readonly role: string;
  readonly isAdministrator: boolean;
  readonly isDisabled: boolean;
  readonly connections: number;
  /** Whether it is a browser, and not another program or a device. */
  readonly isBrowser: boolean;
  /** When it last connected or disconnected. F1 has not always saved it, so it is missing for a client that was last here before that. */
  readonly lastConnected?: number;
  /** Its address on the network when it last connected. */
  readonly address?: string;
}

/** Clients that belong together, so that they can be removed together. */
export interface ClientGroup {
  readonly title: string;
  readonly clients: readonly ShownClient[];
}

export interface ShownPlugin {
  readonly id: string;
  /** What the IDs of its objects begin with. */
  readonly name: string;
  /** The title of the plugin that this is another instance of. */
  readonly instanceOf?: string;
  readonly title: string;
  /** What it does, in a sentence. */
  readonly description?: string;
  readonly version?: string;
  /** An address with the picture in it. */
  readonly icon?: string;
  /** Its objects that have configuration of the plugin as a whole, sorted by name. */
  readonly configured: readonly { readonly id: string; readonly name: string }[];
  readonly isDisabled: boolean;
  /** Whether that can be chosen at all. */
  readonly canBeDisabled: boolean;
  readonly canBeRemoved: boolean;
  /** Whether another instance of it can be added. */
  readonly canHaveMore: boolean;
  /** What is wrong with it, for the user. */
  readonly problems: readonly string[];
  /** Whether it says that something is wrong. One that is disabled says nothing, and one that is missing has no folder any more. */
  readonly health: "well" | "problem" | "disabled" | "missing";
}

/** A plugin that was found and is not used. */
export interface AvailablePlugin {
  readonly name: string;
  readonly title: string;
  readonly description?: string;
  readonly version?: string;
  readonly icon?: string;
  readonly folder: string;
  /** Why it cannot be added. */
  readonly problem?: string;
}

/** What F1 answers when it has looked in the folders again: the titles of those that are new, have changed or are gone. */
export interface LookedAgain {
  readonly found: readonly string[];
  readonly changed: readonly string[];
  readonly gone: readonly string[];
}

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** The clients by whether they have been approved or refused, sorted by name. An installed plugin is a client too, but is managed as a plugin. */
export function readClients(matches: Readonly<Record<string, ClientMatch>>, pluginNames: ReadonlySet<string>): { waiting: ShownClient[]; refused: ShownClient[]; approved: ShownClient[] } {
  const clients = Object.values(matches)
    .map((match) => ({ client: readClient(match), state: match.outputs.waiting?.value !== true ? "approved" : match.outputs.refused?.value === true ? "refused" : "waiting" }))
    .filter(({ client }) => !pluginNames.has(client.name))
    .sort((first, second) => compare(first.client.title, second.client.title) || compare(first.client.name, second.client.name));
  const thatAre = (wanted: string) => clients.filter(({ state }) => state === wanted).map(({ client }) => client);
  return { waiting: thatAre("waiting"), refused: thatAre("refused"), approved: thatAre("approved") };
}

function readClient({ id, name: givenName, description, outputs }: ClientMatch): ShownClient {
  const name = id.slice("client/".length);
  const isBrowser = outputs.type?.value === "browser";
  const [code, lastConnected, address] = [outputs.code?.value, outputs.lastConnected?.value, outputs.networkAddress?.value];
  return {
    id,
    name,
    ...(givenName !== undefined && { givenName }),
    // The name of a browser is made up, so what it says about itself tells more.
    title: givenName ?? (isBrowser ? description : undefined) ?? name,
    ...(description !== undefined && { description }),
    ...(typeof code === "string" && { code }),
    role: typeof outputs.role?.value === "string" ? outputs.role.value : "role/guest",
    isAdministrator: outputs.role?.value === administratorRole,
    isDisabled: outputs.disabled?.value === true,
    connections: Number(outputs.connections?.value ?? 0),
    isBrowser,
    ...(typeof lastConnected === "number" && { lastConnected }),
    ...(typeof address === "string" && { address }),
  };
}

/** What tells one client from another, besides its title. */
export function aboutClient({ name, title, description, address, isBrowser }: ShownClient): string {
  // A program on the computer of F1 can speak for somebody else, as the plugin MCP does.
  const isElsewhere = isBrowser || !/^(127\.|::1$)/.test(address ?? "");
  return [name, description, isElsewhere && address].filter((text) => text && text !== title).join(", ");
}

/** Whether nobody could approve others any more without this client. F1 then refuses to disable it. For a browser, only another browser counts, since a program approves nobody. */
export function isLastAdministrator(client: ShownClient, approved: readonly ShownClient[]): boolean {
  const canApprove = ({ isAdministrator, isDisabled, isBrowser }: ShownClient) => isAdministrator && !isDisabled && (isBrowser || !client.isBrowser);
  return canApprove(client) && approved.filter(canApprove).length === 1;
}

/**
 * The clients that are not connected and may be removed, with those that were used longest ago first. Browsers are grouped by the computer that they are on, as
 * far as its address tells. `own` is the browser that shows the page, which is not among them.
 */
export function groupUnused(approved: readonly ShownClient[], own: ShownClient | undefined): ClientGroup[] {
  const unused = approved.filter((client) => client.connections === 0 && client.id !== own?.id && !isLastAdministrator(client, approved)).sort((first, second) => (first.lastConnected ?? 0) - (second.lastConnected ?? 0));
  const browsers = Map.groupBy(unused.filter(({ isBrowser }) => isBrowser), ({ address }) => address);
  const isOwn = (address: string) => address === own?.address;
  const addresses = [...browsers.keys()].filter((address) => address !== undefined).sort((first, second) => Number(isOwn(second)) - Number(isOwn(first)) || compare(first, second));
  return [
    ...addresses.map((address) => ({ title: isOwn(address) ? `Browsers on this computer, ${address}` : `Browsers on ${address}`, clients: browsers.get(address)! })),
    { title: "Browsers on a computer that is not known", clients: browsers.get(undefined) ?? [] },
    { title: "Programs and devices", clients: unused.filter(({ isBrowser }) => !isBrowser) },
  ].filter(({ clients }) => clients.length > 0);
}

/** Sorted by title. `configured` are the objects that have configuration of a plugin, whichever plugin it is. */
export function readPlugins(matches: Readonly<Record<string, PluginMatch>>, configured: Readonly<Record<string, Pick<PluginMatch, "id" | "name" | "owner">>>): ShownPlugin[] {
  return Object.values(matches)
    .map(({ id, name, description, calls, outputs }): ShownPlugin => ({
      id,
      name: id.slice("plugin/".length),
      title: name ?? id,
      ...(isInstance(outputs.instanceOf?.value) && { instanceOf: outputs.instanceOf.value.title }),
      ...(description !== undefined && { description }),
      ...(typeof outputs.version?.value === "string" && { version: outputs.version.value }),
      ...(typeof outputs.icon?.value === "string" && { icon: outputs.icon.value }),
      configured: Object.values(configured)
        .filter(({ owner }) => `plugin/${owner}` === id)
        .map((object) => ({ id: object.id, name: object.name ?? object.id }))
        .sort((first, second) => compare(first.name, second.name)),
      isDisabled: outputs.disabled?.value === true,
      canBeDisabled: calls?.setDisabled !== undefined,
      canBeRemoved: calls?.remove !== undefined,
      canHaveMore: calls?.addInstance !== undefined,
      problems: outputs.error?.value ?? [],
      health: outputs.missing?.value === true ? "missing" : outputs.disabled?.value === true ? "disabled" : (outputs.error?.value ?? []).length > 0 ? "problem" : "well",
    }))
    .sort((first, second) => compare(first.title, second.title));
}

const isInstance = (value: unknown): value is { title: string } => typeof (value as { title?: unknown } | null | undefined)?.title === "string";

/** An ID for another instance of a plugin that is called this, such as `hue-garage` for "Garage". It can only have small letters, digits and -. */
export function idFrom(plugin: string, title: string): string {
  const letters: Readonly<Record<string, string>> = { æ: "ae", ø: "oe", å: "aa", ß: "ss" };
  const words = title.toLowerCase().replace(/[æøåß]/g, (letter) => letters[letter]!).normalize("NFD").replace(/\p{M}/gu, "").match(/[a-z0-9]+/g) ?? [];
  // A title often begins with what the plugin is called.
  const own = plugin.split("-");
  const rest = own.every((word, index) => words[index] === word) ? words.slice(own.length) : words;
  return [plugin, ...rest].join("-");
}

/** Those that can be added first, and then those that cannot, each sorted by title. */
export function readAvailable(available: readonly AvailablePlugin[]): AvailablePlugin[] {
  return available.toSorted((first, second) => Number(first.problem !== undefined) - Number(second.problem !== undefined) || compare(first.title, second.title));
}

const listed = new Intl.ListFormat("en-GB");

/** What came of looking in the folders again, such as "Found Lamps". */
export function lookedAgainText({ found, changed, gone }: LookedAgain): string {
  const names = (titles: readonly string[]) => listed.format(titles.toSorted(compare));
  const parts = [
    found.length > 0 && `Found ${names(found)}`,
    changed.length > 0 && `${names(changed)} ${changed.length === 1 ? "has" : "have"} changed`,
    gone.length > 0 && `The ${gone.length === 1 ? "folder" : "folders"} of ${names(gone)} ${gone.length === 1 ? "is" : "are"} gone`,
  ].filter((part) => part !== false);
  return parts.length === 0 ? "Nothing new was found" : parts.join(". ");
}
