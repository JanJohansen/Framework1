<script setup lang="ts">
/** Asks before clients are removed, which cannot be undone. With one client it is a question, and with more the user chooses which. */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { momentText } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { aboutClient, type ClientGroup } from "./clients.ts";

const { groups } = defineProps<{ groups: readonly ClientGroup[] }>();
const emit = defineEmits<{ close: [] }>();

const f1 = useF1();
const all = computed(() => groups.flatMap(({ clients }) => clients));
/** Decided when it opens, so that the question does not become another one when all but one have been removed. */
const first = all.value.length === 1 ? all.value[0] : undefined;
/** As it is now, or as it was if it has just been removed. */
const only = computed(() => first && (all.value.find(({ id }) => id === first.id) ?? first));
const chosen = ref<string[]>(first ? [first.id] : []);
/** Without those that have connected or been removed since they were chosen. */
const leaving = computed(() => all.value.filter(({ id }) => chosen.value.includes(id)));
const isBusy = ref(false);
const problems = ref<string[]>([]);

const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
// Then the focus returns to the button that opened it.
onBeforeUnmount(() => window.value?.close());

function chooseAll({ clients }: ClientGroup, isWanted: boolean) {
  const ids = clients.map(({ id }) => id);
  chosen.value = [...chosen.value.filter((id) => !ids.includes(id)), ...(isWanted ? ids : [])];
}

async function remove() {
  isBusy.value = true;
  problems.value = [];
  for (const { id } of leaving.value) await f1.call(`${id}:calls.withdraw`).catch((error) => problems.value.push(error instanceof Error ? error.message : String(error)));
  isBusy.value = false;
  if (problems.value.length === 0) window.value?.close();
}
</script>

<template>
  <dialog ref="window" class="card" aria-label="Remove clients" @close="emit('close')" @click.self="window!.close()">
    <h2>{{ only ? `Remove ${only.title}?` : "Remove clients that are not used" }}</h2>
    <p v-if="only && only.connections > 0" class="warning">It is connected now.</p>
    <p>{{ only ? "It is" : "They are" }} forgotten, and must be approved again to use F1. This cannot be undone.</p>
    <template v-if="!only">
      <fieldset v-for="group in groups" :key="group.title">
        <legend>
          <label><input type="checkbox" :checked="group.clients.every(({ id }) => chosen.includes(id))" @change="chooseAll(group, ($event.target as HTMLInputElement).checked)" /> {{ group.title }}</label>
        </legend>
        <label v-for="client in group.clients" :key="client.id">
          <input v-model="chosen" type="checkbox" :value="client.id" />
          <span>{{ client.title }} <small>{{ [aboutClient(client), client.lastConnected ? momentText(client.lastConnected, "minutes") : "not known when it was last connected"].filter(Boolean).join(", ") }}</small></span>
        </label>
      </fieldset>
    </template>
    <p v-for="problem in problems" :key="problem" class="problem" role="alert">{{ problem }}</p>
    <footer>
      <button type="button" autofocus @click="window!.close()">Cancel</button>
      <button type="button" class="danger" :disabled="isBusy || leaving.length === 0" @click="remove">{{ only || leaving.length === 0 ? "Remove" : `Remove ${leaving.length}` }}</button>
    </footer>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: var(--f1-shadow-dialog);
  box-sizing: border-box;
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  overflow-wrap: anywhere;
  padding: calc(var(--f1-step) * 4);
  width: min(34rem, 100vw - 2rem);
}

dialog::backdrop {
  background: var(--f1-shade);
}

h2 {
  color: var(--f1-text);
  font-size: var(--f1-text-large);
  margin: 0;
}

p {
  margin: calc(var(--f1-step) * 3) 0 0;
}

fieldset {
  border: none;
  margin: calc(var(--f1-step) * 4) 0 0;
  padding: 0;
}

legend {
  font-weight: 650;
  padding: 0;
}

label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2.5);
  padding: var(--f1-step) 0;
}

fieldset > label {
  padding-left: calc(var(--f1-step) * 6);
}

small {
  color: var(--f1-quiet);
  display: block;
}

.warning {
  color: var(--f1-warning);
}

footer {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 3);
  justify-content: flex-end;
  margin-top: calc(var(--f1-step) * 5);
}
</style>
