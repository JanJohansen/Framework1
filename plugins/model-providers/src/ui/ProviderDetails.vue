<script setup lang="ts">
/** What `ModelProviderDetails` of the SDK shows to other plugins: the settings and the models of a model provider, or the form for a new one. */
import { computed, ref, watch } from "vue";
import { ConfigurationEditor, ProgressText, tellEditing, useF1 } from "@f1/sdk/vue";
import NewProvider from "./NewProvider.vue";
import { useAsking, useProviders } from "./use-providers.ts";

/** The key of a model provider, or `new`. */
const { selected } = defineProps<{ selected: string }>();
const emit = defineEmits<{ select: [key?: string] }>();
const f1 = useF1();
const { providers, canChange } = useProviders();
const provider = computed(() => providers.value.find(({ key }) => key === selected));
const { isBusy, problem, ask } = useAsking();
/** What is being done now, for the progress. */
const doing = ref("");

const name = ref("");
watch(() => provider.value?.name, (now, before) => {
  if (name.value === (before ?? "")) name.value = now ?? "";
}, { immediate: true });
const isRenamed = computed(() => provider.value !== undefined && name.value !== provider.value.name);
tellEditing(() => isRenamed.value);

const call = (what: string, called: string, given: Record<string, unknown> = {}) => {
  doing.value = what;
  return ask(() => f1.call(`${provider.value!.id}:calls.${called}`, given));
};
const isRemoving = ref(false);
async function remove() {
  await call("Removing", "remove");
  if (!problem.value) emit("select");
}
/** What the configuration editor says by itself is not said twice. */
const problems = computed(() => (provider.value?.problems ?? []).filter((text) => !text.startsWith("Configuration: ")));
</script>

<template>
  <NewProvider v-if="selected === 'new'" @made="(key: string) => emit('select', key)" />
  <section v-else-if="provider" class="card details" :aria-label="provider.name">
    <h2 class="card-heading">{{ provider.name }}</h2>
    <p class="quiet-text address">{{ provider.address }}</p>
    <p v-for="text in problems" :key="text" role="alert">{{ text }}</p>
    <form v-if="canChange" class="rename" @submit.prevent="call('Saving', 'rename', { name })">
      <label>Name<input v-model="name" required maxlength="200" /></label>
      <button v-if="isRenamed" :disabled="isBusy">Rename</button>
    </form>
    <ConfigurationEditor :key="provider.id" :object="provider.id" />
    <div class="models">
      <h3>Models</h3>
      <ul v-if="provider.models.length"><li v-for="model in provider.models" :key="model">{{ model }}</li></ul>
      <p v-else class="quiet-text">{{ provider.isOn ? "There are none to show." : "It is off, so it is not asked for its models." }}</p>
    </div>
    <p v-if="problem" role="alert">{{ problem }}</p>
    <div class="buttons">
      <button type="button" :disabled="isBusy || !provider.isOn" @click="call('Connecting', 'look')">Look again</button>
      <template v-if="canChange">
        <button v-if="!isRemoving" type="button" class="danger" :disabled="isBusy" @click="isRemoving = true">Remove</button>
        <template v-else>
          <span>Its key is deleted, and agents that have chosen its models cannot use them any more.</span>
          <button type="button" class="danger" :disabled="isBusy" @click="remove">Remove {{ provider.name }}</button>
          <button type="button" class="quiet" @click="isRemoving = false">Cancel</button>
        </template>
      </template>
      <ProgressText v-if="isBusy" :text="doing" />
    </div>
    <p class="quiet-text note">Only F1 has the key. Agents reach the models through a local proxy.</p>
  </section>
</template>

<style scoped>
.details { min-height: 0; overflow: auto; }
.rename { align-items: end; display: flex; gap: calc(var(--f1-step) * 2); padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4); }
label { display: grid; flex: 1; gap: var(--f1-step); max-width: 30rem; }
.models { border-top: 1px solid var(--f1-line); padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4); }
h3 { font-size: var(--f1-text-normal); margin: 0 0 calc(var(--f1-step) * 2); }
ul { display: grid; gap: var(--f1-step); list-style: none; margin: 0; max-height: 20rem; overflow: auto; padding: 0; }
li { overflow-wrap: anywhere; }
.buttons { align-items: center; display: flex; flex-wrap: wrap; gap: calc(var(--f1-step) * 2); padding: 0 calc(var(--f1-step) * 4); }
.quiet-text { color: var(--f1-quiet); font-size: var(--f1-text-small); margin: 0; }
.address { overflow-wrap: anywhere; padding: 0 calc(var(--f1-step) * 4); }
.note { padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4); }
</style>
