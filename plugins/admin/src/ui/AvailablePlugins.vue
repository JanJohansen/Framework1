<script setup lang="ts">
/** The plugins that were found and are not used, which an administrator can add. */
import { computed, ref, watch } from "vue";
import { useF1 } from "@f1/sdk/vue";
import AskFirst from "./AskFirst.vue";
import type { AvailablePlugin } from "./clients.ts";
import PluginIcon from "./PluginIcon.vue";
import { useCalls } from "./use-calls.ts";

const { plugins, canChange } = defineProps<{ plugins: readonly AvailablePlugin[]; canChange: boolean }>();
const f1 = useF1();
const { call, problem } = useCalls(() => "f1/plugins");
const app = f1.subscribe("f1/app:outputs.title.value");
const appTitle = computed(() => (typeof app.data === "string" ? app.data : "F1"));
const asked = ref<AvailablePlugin>();
/** The names of those that are on their way, since a UI can take some seconds to compile. */
const adding = ref<readonly string[]>([]);
watch(() => plugins, () => (adding.value = adding.value.filter((name) => plugins.some((plugin) => plugin.name === name))));

async function add({ name }: AvailablePlugin) {
  await f1.call("f1/plugins:calls.add", { name });
  if (plugins.some((plugin) => plugin.name === name)) adding.value = [...adding.value, name];
}
</script>

<template>
  <div class="available">
    <header>
      <h3>Available</h3>
      <button type="button" :disabled="!canChange" title="Looks in the folders again" @click="call('find')">Look again</button>
    </header>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
    <p v-if="plugins.length === 0" class="quiet">There are no others. To add one, put its folder in <code>plugins</code> in the folder where {{ appTitle }} saves its data, and look again.</p>
    <ul v-else>
      <li v-for="plugin in plugins" :key="plugin.folder">
        <PluginIcon :icon="plugin.icon" />
        <div class="about">
          <span class="name">{{ plugin.title }}</span> <small v-if="plugin.version">{{ plugin.version }}</small>
          <small v-if="plugin.description" class="line">{{ plugin.description }}</small>
          <small class="line">{{ plugin.folder }}</small>
          <span v-if="plugin.problem" class="problem line">{{ plugin.problem }}</span>
        </div>
        <button v-if="!plugin.problem" type="button" :disabled="!canChange || adding.includes(plugin.name)" :aria-label="`Add ${plugin.title}`" @click="asked = plugin">{{ adding.includes(plugin.name) ? "Adding …" : "Add …" }}</button>
      </li>
    </ul>
    <AskFirst v-if="asked" :title="`Add ${asked.title}?`" action="Add" :carry-out="() => add(asked!)" @close="asked = undefined">
      <p class="warning">A plugin can do whatever {{ appTitle }} itself can do on the computer that it runs on, such as read files and use the network.</p>
      <p>Add it only if you trust whoever made it. Until then, none of its code runs.</p>
    </AskFirst>
  </div>
</template>

<style scoped>
.available {
  border-top: 1px solid var(--f1-line);
  margin-block: 0.75rem;
  padding-top: 0.75rem;
}

header,
li {
  align-items: center;
  display: flex;
  gap: 0.35rem 0.75rem;
}

header {
  justify-content: space-between;
}

h3 {
  font-size: 1rem;
  margin: 0;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  padding: 0.5rem 0.6rem;
}

li + li {
  border-top: 1px solid var(--f1-line);
}

.about {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.line {
  display: block;
}

small,
.quiet {
  color: var(--f1-quiet);
}

p {
  margin: 0.5rem 0 0;
}

.problem {
  color: var(--f1-bad);
}

.warning {
  color: var(--f1-warning);
}

button {
  white-space: nowrap;
}
</style>
