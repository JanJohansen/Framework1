<script setup lang="ts">
/** Chooses the tools of F1 in an agent definition: those that are always there and those of the plugins, grouped by plugin and level. */
import { computed, onMounted, ref } from "vue";
import { mcpLevels } from "@f1/sdk";
import { ProgressText, useF1 } from "@f1/sdk/vue";
import type { OfferedTool } from "../types/own-types.ts";

/** The IDs of those that are chosen, such as `f1/find_objects`. */
const { chosen } = defineProps<{ chosen: readonly string[] }>();
const emit = defineEmits<{ change: [chosen: readonly string[]] }>();
const f1 = useF1();
const plugins = f1.subscribe({ type: "plugin@1" }, ["name"]);
const offered = ref<readonly OfferedTool[]>();
const problem = ref("");

async function load() {
  problem.value = "";
  try {
    offered.value = (await f1.call("orchestrator/agent-tools:calls.offered")) as OfferedTool[];
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  }
}
onMounted(load);

const nameOf = (plugin: string) => (plugin === "f1" ? "All objects" : (plugins.data[`plugin/${plugin}`]?.name ?? plugin));
const groups = computed(() =>
  [...new Set((offered.value ?? []).map(({ plugin }) => plugin))].map((plugin) => ({
    plugin,
    name: nameOf(plugin),
    levels: mcpLevels
      .map(({ value, name }) => ({ level: value, name, tools: offered.value!.filter((tool) => tool.plugin === plugin && tool.level === value) }))
      .filter(({ tools }) => tools.length > 0),
  })),
);
/** Such as those of a plugin that does not run now. They are kept, and work again with it. */
const gone = computed(() => (offered.value ? chosen.filter((id) => !offered.value!.some((tool) => tool.id === id)) : []));
const toggle = (id: string) => emit("change", chosen.includes(id) ? chosen.filter((each) => each !== id) : [...chosen, id]);
</script>

<template>
  <details class="tools">
    <summary>{{ chosen.length === 0 ? "No tools of F1" : chosen.length === 1 ? "1 tool of F1" : `${chosen.length} tools of F1` }}</summary>
    <p>With them, the agents read and control what is in F1, such as lamps. The permission mode is about files and commands, and does not limit these tools. An administrator approves the definition before they can be used.</p>
    <p v-if="problem" role="alert">{{ problem }} <button type="button" @click="load">Try again</button></p>
    <ProgressText v-else-if="!offered" text="Loading the tools" />
    <fieldset v-for="{ plugin, name, levels } in groups" :key="plugin">
      <legend>{{ name }}</legend>
      <div v-for="{ level, name: levelName, tools } in levels" :key="level" role="group" :aria-label="`${name}, ${levelName}`">
        <span class="level">{{ levelName }}</span>
        <label v-for="tool in tools" :key="tool.id" :title="tool.description"><input type="checkbox" :checked="chosen.includes(tool.id)" @change="toggle(tool.id)" /><span>{{ tool.title }}</span></label>
      </div>
    </fieldset>
    <fieldset v-if="gone.length">
      <legend>Not available now</legend>
      <label v-for="id in gone" :key="id"><input type="checkbox" checked @change="toggle(id)" /><span>{{ id }}</span></label>
    </fieldset>
  </details>
</template>

<style scoped>
summary { cursor: pointer; min-height: 1.6rem; }
p { color: var(--f1-quiet); font-size: var(--f1-text-small); margin: var(--f1-step) 0; }
fieldset { border: 1px solid var(--f1-line); border-radius: var(--f1-radius); display: grid; gap: calc(var(--f1-step) * 2); margin: calc(var(--f1-step) * 2) 0; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3); }
legend { font-weight: 550; padding-inline: var(--f1-step); }
.level { color: var(--f1-quiet); display: block; font-size: var(--f1-text-small); }
label { align-items: center; display: flex; gap: calc(var(--f1-step) * 2); min-height: 1.8rem; }
[role="alert"] { color: var(--f1-bad); }
</style>
