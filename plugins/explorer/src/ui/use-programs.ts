import { computed, shallowRef, watch, onScopeDispose, type Ref, type ComputedRef } from "vue";
import { useF1 } from "@f1/sdk/vue";
import type { Subscription } from "@f1/sdk";
import { programsOf, type ClientFacts, type PluginFacts, type ProgramGroups, type ProgramKind } from "./programs.ts";
import type { RequestedPart } from "./used-by.ts";

/** What Programs needs of each client. `_subscriptions` and `_requests` are on demand, so F1 computes them only while Programs is open. */
const clientParts = ["outputs.kind.value", "outputs.connections.value", "outputs.waiting.value", "outputs.disabled.value", "outputs._subscriptions.value", "outputs._requests.value"] as const;
/** What Programs needs of each plugin: whether it has a server, whether it is disabled, and what is wrong with it. */
const pluginParts = ["outputs.server.value", "outputs.disabled.value", "outputs.error.value"] as const;

/** The shape of a query match, as far as Programs reads it. */
interface ClientMatch {
  readonly id: string;
  readonly outputs?: Partial<Record<"kind" | "connections" | "waiting" | "disabled" | "_subscriptions" | "_requests", { value?: unknown }>>;
}
interface PluginMatch {
  readonly id: string;
  readonly name?: string;
  readonly outputs?: Partial<Record<"server" | "disabled" | "error", { value?: unknown }>>;
}

/**
 * The cards of Programs, as they are now. The subscriptions to the clients and plugins are made only while `isOpen` is true, so
 * nothing is followed while another part is open. `ownedCountOf` counts the objects that an owner has.
 */
export function usePrograms(isOpen: Ref<boolean>, showsDisconnected: Ref<boolean>, ownedCountOf: ComputedRef<(name: string) => number>): {
  groups: ComputedRef<ProgramGroups>;
  isLoaded: Ref<boolean>;
} {
  const f1 = useF1();
  const clients = shallowRef<Subscription<Record<string, ClientMatch>> | undefined>();
  const plugins = shallowRef<Subscription<Record<string, PluginMatch>> | undefined>();
  const isLoaded = shallowRef(false);

  function start() {
    clients.value = f1.subscribe({ type: "client@1" }, clientParts) as unknown as Subscription<Record<string, ClientMatch>>;
    plugins.value = f1.subscribe({ type: "plugin@1" }, pluginParts) as unknown as Subscription<Record<string, PluginMatch>>;
    Promise.all([clients.value.ready, plugins.value.ready]).then(() => (isLoaded.value = true));
  }

  function stop() {
    clients.value?.cancel();
    plugins.value?.cancel();
    clients.value = undefined;
    plugins.value = undefined;
    isLoaded.value = false;
  }

  watch(isOpen, (open) => (open ? start() : stop()), { immediate: true });
  onScopeDispose(stop);

  const groups = computed<ProgramGroups>(() => {
    const clientFacts = Object.values(clients.value?.data ?? {}).map(clientFactsOf);
    const pluginFacts = Object.values(plugins.value?.data ?? {}).map(pluginFactsOf);
    return programsOf(clientFacts, pluginFacts, ownedCountOf.value, showsDisconnected.value);
  });
  return { groups, isLoaded };
}

function clientFactsOf(match: ClientMatch): ClientFacts {
  const outputs = match.outputs ?? {};
  return {
    id: match.id,
    kind: kindOf(outputs.kind?.value),
    connections: typeof outputs.connections?.value === "number" ? outputs.connections.value : undefined,
    waiting: outputs.waiting?.value === true,
    disabled: outputs.disabled?.value === true,
    subscriptions: listOf<string>(outputs._subscriptions?.value, (item): item is string => typeof item === "string"),
    requests: listOf<RequestedPart>(outputs._requests?.value, isRequest),
  };
}

function pluginFactsOf(match: PluginMatch): PluginFacts {
  const outputs = match.outputs ?? {};
  const name = match.id.slice("plugin/".length);
  return {
    name,
    title: match.name ?? name,
    hasServer: outputs.server?.value === true,
    disabled: outputs.disabled?.value === true,
    errors: listOf<string>(outputs.error?.value, (item): item is string => typeof item === "string"),
  };
}

function kindOf(value: unknown): ProgramKind | undefined {
  return value === "plugin" || value === "browser" || value === "device" ? value : undefined;
}

function isRequest(value: unknown): value is RequestedPart {
  return typeof value === "object" && value !== null && typeof (value as RequestedPart).address === "string" && typeof (value as RequestedPart).ts === "number";
}

function listOf<Item>(value: unknown, isItem: (item: unknown) => item is Item): Item[] {
  return Array.isArray(value) ? value.filter(isItem) : [];
}
