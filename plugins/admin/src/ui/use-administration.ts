import { computed, ref } from "vue";
import { pluginConfiguration } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { clientParts, pluginParts, readAvailable, readClients, readPlugins, type AvailablePlugin } from "./clients.ts";

/** All clients and plugins as they are now, and whether this browser may change anything. Call it in `setup`. */
export function useAdministration() {
  const f1 = useF1();
  const clientMatches = f1.subscribe({ type: "client@1" }, clientParts);
  const pluginMatches = f1.subscribe({ type: "plugin@1" }, pluginParts);
  const available = f1.subscribe("f1/plugins:outputs.available.value");
  const configured = f1.subscribe({ type: pluginConfiguration });
  /** Until then, an installed plugin could look like another client. */
  const isLoaded = ref(false);
  Promise.all([clientMatches.ready, pluginMatches.ready]).then(() => (isLoaded.value = true));

  const pluginNames = computed(() => new Set(Object.keys(pluginMatches.data).map((id) => id.slice("plugin/".length))));
  const clients = computed(() => readClients(clientMatches.data, pluginNames.value));
  const isAdministrator = computed(() => clients.value.approved.some(({ name, isAdministrator, isDisabled }) => name === f1.name && isAdministrator && !isDisabled));

  return {
    /** The browser that shows the page. */
    own: computed(() => clients.value.approved.find(({ name }) => name === f1.name)),
    isLoaded,
    waiting: computed(() => clients.value.waiting),
    approved: computed(() => clients.value.approved),
    plugins: computed(() => readPlugins(pluginMatches.data, configured.data)),
    available: computed(() => readAvailable((available.data as readonly AvailablePlugin[] | undefined) ?? [])),
    isAdministrator,
    /** F1 decides, but what it would refuse is not offered. */
    canChange: computed(() => isAdministrator.value && f1.connection === "connected"),
  };
}
