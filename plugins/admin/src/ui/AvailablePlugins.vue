<script setup lang="ts">
/** The plugins that were found and are not used, which an administrator can add. */
import { computed, ref, watch } from "vue";
import { clockText } from "@f1/sdk";
import { ProgressText, useF1 } from "@f1/sdk/vue";
import AskFirst from "./AskFirst.vue";
import { lookedAgainText, type AvailablePlugin, type LookedAgain } from "./clients.ts";
import PluginIcon from "./PluginIcon.vue";

const { plugins, canChange } = defineProps<{ plugins: readonly AvailablePlugin[]; canChange: boolean }>();
const f1 = useF1();
/** What came of looking again, or why it was refused. */
const answer = ref<{ text: string; isProblem?: boolean }>();
const isLooking = ref(false);
const app = f1.subscribe("f1/app:outputs.title.value");
const appTitle = computed(() => (typeof app.data === "string" ? app.data : "F1"));
const asked = ref<AvailablePlugin>();
/** The names of those that are on their way, since a UI can take some seconds to compile. */
const adding = ref<readonly string[]>([]);
watch(() => plugins, () => (adding.value = adding.value.filter((name) => plugins.some((plugin) => plugin.name === name))));

async function lookAgain() {
  isLooking.value = true;
  try {
    const looked = (await f1.call("f1/plugins:calls.find")) as LookedAgain;
    // With the time, so that one sees that it has happened when the answer is the same as before.
    answer.value = { text: `${lookedAgainText(looked)} (${clockText(Date.now())})` };
  } catch (error) {
    answer.value = { text: error instanceof Error ? error.message : String(error), isProblem: true };
  }
  isLooking.value = false;
}

async function add({ name }: AvailablePlugin) {
  await f1.call("f1/plugins:calls.add", { name });
  if (plugins.some((plugin) => plugin.name === name)) adding.value = [...adding.value, name];
}
</script>

<template>
  <div class="available">
    <header>
      <h3>Available</h3>
      <ProgressText v-if="isLooking" text="Scanning" />
      <small v-else-if="answer && !answer.isProblem" class="answer" role="status">{{ answer.text }}</small>
      <button type="button" :disabled="!canChange || isLooking" title="Scans the plugin folders again" @click="lookAgain">Scan again</button>
    </header>
    <p v-if="answer?.isProblem" class="problem" role="alert">{{ answer.text }}</p>
    <p v-if="plugins.length === 0" class="quiet">There are no others. To add one, put its folder in <code>plugins</code> in the folder where {{ appTitle }} saves its data, and scan again.</p>
    <ul v-else>
      <li v-for="plugin in plugins" :key="plugin.folder">
        <PluginIcon :icon="plugin.icon" />
        <div class="about">
          <span class="name">{{ plugin.title }}</span> <small v-if="plugin.version">{{ plugin.version }}</small>
          <small v-if="plugin.description" class="line">{{ plugin.description }}</small>
          <small class="line">{{ plugin.folder }}</small>
          <span v-if="plugin.problem" class="problem line">{{ plugin.problem }}</span>
        </div>
        <ProgressText v-if="adding.includes(plugin.name)" text="Adding" />
        <button v-else-if="!plugin.problem" type="button" :disabled="!canChange" :aria-label="`Add ${plugin.title}`" @click="asked = plugin">Add …</button>
      </li>
    </ul>
    <AskFirst v-if="asked" :title="`Add ${asked.title}?`" action="Add" doing="Adding" :carry-out="() => add(asked!)" @close="asked = undefined">
      <p class="warning">A plugin can do whatever {{ appTitle }} itself can do on the computer that it runs on, such as read files and use the network.</p>
      <p>Add it only if you trust whoever made it. Until then, none of its code runs.</p>
    </AskFirst>
  </div>
</template>

<style scoped>
.available {
  border-top: 1px solid var(--f1-line);
  margin-block: calc(var(--f1-step) * 3);
  padding-top: calc(var(--f1-step) * 3);
}

header,
li {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 3);
}

header {
  justify-content: space-between;
}

.answer {
  flex: 1;
  text-align: right;
}

h3 {
  font-size: var(--f1-text-large);
  margin: 0;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 2.5);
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
  margin: calc(var(--f1-step) * 2) 0 0;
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
