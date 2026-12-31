import { computed, shallowRef, watch, onScopeDispose, type Ref, type ComputedRef } from "vue";
import { useF1 } from "@f1/sdk/vue";
import type { Subscription } from "@f1/sdk";
import { programsOf, type ClientFacts, type PluginFacts, type ProgramGroups, type ProgramType } from "./programs.ts";
import { sampleOf, withSample, type TrafficRates, type TrafficSample } from "./traffic.ts";
import type { RequestedPart } from "./used-by.ts";

/**
 * What Programs needs of each client. `_subscriptions`, `_requests` and `_traffic` are on demand, so F1 computes them only while
 * Programs is open, and the graph of traffic begins then.
 */
const clientParts = [
  "outputs.type.value",
  "outputs.connections.value",
  "outputs.waiting.value",
  "outputs.disabled.value",
  "outputs._subscriptions.value",
  "outputs._requests.value",
  "outputs._traffic.value",
] as const;
/** What Programs needs of each plugin: whether it has a server, whether it is disabled, and what is wrong with it. */
const pluginParts = ["outputs.server.value", "outputs.disabled.value", "outputs.error.value"] as const;

/** The shape of a query match, as far as Programs reads it. */
interface ClientMatch {
  readonly id: string;
  readonly name?: string;
  readonly description?: string;
  readonly outputs?: Partial<Record<"type" | "connections" | "waiting" | "disabled" | "_subscriptions" | "_requests" | "_traffic", { value?: unknown }>>;
}
interface PluginMatch {
  readonly id: string;
  readonly name?: string;
  readonly outputs?: Partial<Record<"server" | "disabled" | "error", { value?: unknown }>>;
}

/** The graph of each program, by the ID of its client object, as the samples of its traffic. */
export type TrafficHistory = Readonly<Record<string, readonly TrafficSample[]>>;

/**
 * The cards of Programs, as they are now, and the history of the traffic of each. The subscriptions to the clients and plugins are
 * made only while `isOpen` is true, so nothing is followed while another part is open, and the history starts again each time.
 * `ownedCountOf` counts the objects that an owner has.
 */
export function usePrograms(
  isOpen: Ref<boolean>,
  showsDisconnected: Ref<boolean>,
  ownedCountOf: ComputedRef<(name: string) => number>,
): {
  groups: ComputedRef<ProgramGroups>;
  history: Ref<TrafficHistory>;
  isLoaded: Ref<boolean>;
} {
  const f1 = useF1();
  const clients = shallowRef<Subscription<Record<string, ClientMatch>> | undefined>();
  const plugins = shallowRef<Subscription<Record<string, PluginMatch>> | undefined>();
  const isLoaded = shallowRef(false);
  const history = shallowRef<TrafficHistory>({});
  /** The last traffic of each client that the history has, as text, so that a value that has not changed adds no sample. */
  let lastSeen = new Map<string, string>();

  function start() {
    history.value = {};
    lastSeen = new Map();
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

  // Each time F1 sends new traffic for a client, it is one more sample of the graph.
  watch(
    () => clients.value?.data,
    (data) => {
      for (const [id, match] of Object.entries(data ?? {})) {
        const rates = match.outputs?._traffic?.value;
        if (!isRates(rates)) continue;
        const text = JSON.stringify(rates);
        if (lastSeen.get(id) === text) continue;
        lastSeen.set(id, text);
        history.value = { ...history.value, [id]: withSample(history.value[id] ?? [], sampleOf(rates, Date.now())) };
      }
    },
  );

  const groups = computed<ProgramGroups>(() => {
    const clientFacts = Object.values(clients.value?.data ?? {}).map(clientFactsOf);
    const pluginFacts = Object.values(plugins.value?.data ?? {}).map(pluginFactsOf);
    return programsOf(clientFacts, pluginFacts, ownedCountOf.value, showsDisconnected.value);
  });
  return { groups, history, isLoaded };
}

function clientFactsOf(match: ClientMatch): ClientFacts {
  const outputs = match.outputs ?? {};
  const rates = outputs._traffic?.value;
  return {
    id: match.id,
    name: match.name,
    description: match.description,
    type: typeOf(outputs.type?.value),
    connections: typeof outputs.connections?.value === "number" ? outputs.connections.value : undefined,
    waiting: outputs.waiting?.value === true,
    disabled: outputs.disabled?.value === true,
    subscriptions: listOf<string>(outputs._subscriptions?.value, (item): item is string => typeof item === "string"),
    requests: listOf<RequestedPart>(outputs._requests?.value, isRequest),
    traffic: isRates(rates) ? rates : undefined,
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

function typeOf(value: unknown): ProgramType | undefined {
  return value === "plugin" || value === "browser" || value === "device" ? value : undefined;
}

function isRequest(value: unknown): value is RequestedPart {
  return typeof value === "object" && value !== null && typeof (value as RequestedPart).address === "string" && typeof (value as RequestedPart).ts === "number";
}

/** The rates that F1 sends for a client: messages and bytes, from it and to it. */
function isRates(value: unknown): value is TrafficRates {
  const isCount = (count: unknown) =>
    typeof count === "object" && count !== null && typeof (count as { messages?: unknown }).messages === "number" && typeof (count as { bytes?: unknown }).bytes === "number";
  return typeof value === "object" && value !== null && isCount((value as TrafficRates).from) && isCount((value as TrafficRates).to);
}

function listOf<Item>(value: unknown, isItem: (item: unknown) => item is Item): Item[] {
  return Array.isArray(value) ? value.filter(isItem) : [];
}
