import type { Match } from "@f1/sdk";

/** What the lists need to know about each client and plugin. Both types of objects belong to F1. */
export const clientParts = ["description", "outputs.waiting", "outputs.administrator", "outputs.disabled", "outputs.connections", "outputs.code"] as const;
export const pluginParts = ["calls", "outputs.disabled", "outputs.error"] as const;

export type ClientMatch = Match<unknown, (typeof clientParts)[number]>;
export type PluginMatch = Match<unknown, (typeof pluginParts)[number]>;

export interface ShownClient {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  /** What the device shows while it waits for approval. */
  readonly code?: string;
  readonly isAdministrator: boolean;
  readonly isDisabled: boolean;
  readonly connections: number;
}

export interface ShownPlugin {
  readonly id: string;
  readonly title: string;
  /** Its objects that have configuration of the plugin as a whole, sorted by name. */
  readonly configured: readonly { readonly id: string; readonly name: string }[];
  readonly isDisabled: boolean;
  /** Whether that can be chosen at all. */
  readonly canBeDisabled: boolean;
  /** What is wrong with it, for the user. */
  readonly problems: readonly string[];
  /** Whether it says that something is wrong. One that is disabled says nothing. */
  readonly health: "well" | "problem" | "disabled";
}

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** The clients by whether they have been approved, sorted by name. An installed plugin is a client too, but is managed as a plugin. */
export function readClients(matches: Readonly<Record<string, ClientMatch>>, pluginNames: ReadonlySet<string>): { waiting: ShownClient[]; approved: ShownClient[] } {
  const clients = Object.values(matches)
    .map((match) => ({ client: readClient(match), isWaiting: match.outputs.waiting?.value === true }))
    .filter(({ client }) => !pluginNames.has(client.name))
    .sort((first, second) => compare(first.client.name, second.client.name));
  const withWaiting = (wanted: boolean) => clients.filter(({ isWaiting }) => isWaiting === wanted).map(({ client }) => client);
  return { waiting: withWaiting(true), approved: withWaiting(false) };
}

function readClient({ id, description, outputs }: ClientMatch): ShownClient {
  const code = outputs.code?.value;
  return {
    id,
    name: id.slice("client/".length),
    ...(description !== undefined && { description }),
    ...(typeof code === "string" && { code }),
    isAdministrator: outputs.administrator?.value === true,
    isDisabled: outputs.disabled?.value === true,
    connections: Number(outputs.connections?.value ?? 0),
  };
}

/** Whether nobody could approve others any more without this client. F1 then refuses to disable it. */
export function isLastAdministrator(client: ShownClient, approved: readonly ShownClient[]): boolean {
  const canApprove = ({ isAdministrator, isDisabled }: ShownClient) => isAdministrator && !isDisabled;
  return canApprove(client) && approved.filter(canApprove).length === 1;
}

/** Sorted by title. `configured` are the objects that have configuration of a plugin, whichever plugin it is. */
export function readPlugins(matches: Readonly<Record<string, PluginMatch>>, configured: Readonly<Record<string, Pick<PluginMatch, "id" | "name" | "owner">>>): ShownPlugin[] {
  return Object.values(matches)
    .map(({ id, name, calls, outputs }): ShownPlugin => ({
      id,
      title: name ?? id,
      configured: Object.values(configured)
        .filter(({ owner }) => `plugin/${owner}` === id)
        .map((object) => ({ id: object.id, name: object.name ?? object.id }))
        .sort((first, second) => compare(first.name, second.name)),
      isDisabled: outputs.disabled?.value === true,
      canBeDisabled: calls?.setDisabled !== undefined,
      problems: outputs.error?.value ?? [],
      health: outputs.disabled?.value === true ? "disabled" : (outputs.error?.value ?? []).length > 0 ? "problem" : "well",
    }))
    .sort((first, second) => compare(first.title, second.title));
}
