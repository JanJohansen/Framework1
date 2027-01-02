import { computed, ref } from "vue";
import { pluginConfiguration } from "@f1/sdk";
import { useAccess, useF1 } from "@f1/sdk/vue";
import { clientParts, pluginParts, readAvailable, readClients, readPlugins, type AvailablePlugin } from "./clients.ts";
import { readRoles, roleParts } from "./roles.ts";

/** All clients and plugins as they are now, and whether this browser may change anything. Call it in `setup`. */
export function useAdministration() {
  const f1 = useF1();
  const clientMatches = f1.subscribe({ type: "client@1" }, clientParts);
  const pluginMatches = f1.subscribe({ type: "plugin@1" }, pluginParts);
  const available = f1.subscribe("f1/plugins:outputs.available.value");
  const roleMatches = f1.subscribe({ type: "role@1" }, roleParts);
  const access = useAccess(f1);
  const configured = f1.subscribe({ type: pluginConfiguration });
  const news = f1.subscribe("f1/update:outputs.news.value");
  /** Until then, an installed plugin could look like another client. */
  const isLoaded = ref(false);
  Promise.all([clientMatches.ready, pluginMatches.ready, roleMatches.ready, access.ready]).then(() => (isLoaded.value = true));

  const pluginNames = computed(() => new Set(Object.keys(pluginMatches.data).map((id) => id.slice("plugin/".length))));
  const clients = computed(() => readClients(clientMatches.data, pluginNames.value));
  const plugins = computed(() => readPlugins(pluginMatches.data, configured.data));
  /** What Admin decides needs the same level as a change to a client. */
  const mayAdminister = computed(() => access.allows(clientMatches.data[`client/${f1.name}`], "administer"));

  return {
    /** The browser that shows the page. */
    own: computed(() => clients.value.approved.find(({ name }) => name === f1.name)),
    isLoaded,
    waiting: computed(() => clients.value.waiting),
    refused: computed(() => clients.value.refused),
    approved: computed(() => clients.value.approved),
    plugins,
    /** Those that cannot do what they are for. */
    failing: computed(() => plugins.value.filter(({ health }) => health === "problem" || health === "missing")),
    hasNewVersion: computed(() => Array.isArray(news.data) && news.data.length > 0),
    available: computed(() => readAvailable((available.data as readonly AvailablePlugin[] | undefined) ?? [])),
    roles: computed(() => readRoles(roleMatches.data)),
    /** What people call the role of this browser. */
    roleName: computed(() => access.roleName),
    mayAdminister,
    /** F1 decides, but what it would refuse is not offered. */
    canChange: computed(() => mayAdminister.value && f1.connection === "connected"),
  };
}
