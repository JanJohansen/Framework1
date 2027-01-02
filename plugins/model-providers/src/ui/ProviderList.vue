<script setup lang="ts">
/** What `ModelProviderList` of the SDK shows to other plugins: the model providers in the order in which they are tried. */
import { Icon, SeveritySign } from "@f1/sdk/vue";
import { useAsking, useProviders, type ShownProvider } from "./use-providers.ts";

defineProps<{ selected?: string }>();
const emit = defineEmits<{ select: [key: string] }>();
const { providers, canChange, setOrder } = useProviders();
const { isBusy, problem, ask } = useAsking();

function moveUp(index: number) {
  const ids = providers.value.map(({ id }) => id);
  void ask(() => setOrder(ids.with(index, ids[index - 1]!).with(index - 1, ids[index]!)));
}
function stateOf({ isOn, isReachable, models }: ShownProvider): string {
  if (!isOn) return "Off";
  if (isReachable === undefined) return "Connecting";
  return isReachable ? (models.length === 1 ? "1 model" : `${models.length} models`) : "Cannot be used";
}
</script>

<template>
  <section class="card list" aria-label="Model providers">
    <h2 class="card-heading"><span>Model providers</span><button v-if="canChange" type="button" class="with-icon" @click="emit('select', 'new')"><Icon name="add" />New model provider</button></h2>
    <p v-if="!providers.length" class="quiet-text">There are none yet. A model provider is a program or a service with AI models, such as Unsloth.</p>
    <div v-for="(each, index) in providers" :key="each.id" class="entry" :class="{ selected: each.key === selected }">
      <button type="button" class="quiet open" @click="emit('select', each.key)">
        <span class="name">{{ each.name }}<SeveritySign v-if="each.isOn && each.problems.length" severity="warning" /></span>
        <span class="about">{{ stateOf(each) }}{{ each.isUsedUnchosen ? ", used without being chosen" : "" }}</span>
      </button>
      <button v-if="canChange && providers.length > 1" type="button" class="quiet" :disabled="index === 0 || isBusy" :aria-label="`Use ${each.name} earlier`" title="Earlier" @click="moveUp(index)">↑</button>
    </div>
    <p v-if="problem" role="alert">{{ problem }}</p>
  </section>
</template>

<style scoped>
.list { display: flex; flex: none; flex-direction: column; }
.card-heading span { flex: 1; }
.entry { align-items: center; border-bottom: 1px solid var(--f1-line); display: flex; padding-right: calc(var(--f1-step) * 2); }
.entry.selected { background: var(--f1-selected); }
.open { border-radius: 0; display: grid; flex: 1; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4); text-align: left; }
.name { align-items: center; display: flex; font-weight: 550; gap: calc(var(--f1-step) * 1.5); overflow-wrap: anywhere; }
.about, .quiet-text { color: var(--f1-quiet); font-size: var(--f1-text-small); }
.quiet-text { margin: calc(var(--f1-step) * 4); }
</style>
