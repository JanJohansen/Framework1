<script setup lang="ts">
/** What can be changed about a link: where it leads and what it is called. */
import { computed, ref } from "vue";
import { ChoiceControl } from "@f1/sdk/vue";
import { longestName, type PageLinkCard } from "../types/layout.ts";
import { boardOfTarget, targetFrom, targetOfBoard } from "../types/page-link.ts";
import type { CardChange } from "./edit-layout.ts";

const { card, boards } = defineProps<{ card: PageLinkCard; /** All dashboards. */ boards: readonly { readonly id: string; readonly name: string }[]; /** What it is called without a name of its own. */ usualName: string }>();
const emit = defineEmits<{ change: [change: CardChange]; remove: [] }>();

const [nothing, another] = ["", "another"];
/** The user has chosen to write an address, also before there is one. */
const writes = ref(card.to !== undefined && boardOfTarget(card.to) === undefined);
const chosen = computed(() => (writes.value ? another : (boardOfTarget(card.to) ?? nothing)));
const choices = computed(() => [
  ...(chosen.value === nothing ? [{ value: nothing, name: "Choose …" }] : []),
  ...boards.map(({ id, name }) => ({ value: id, name })),
  // The dashboard that it leads to can have been removed.
  ...(chosen.value !== nothing && chosen.value !== another && !boards.some(({ id }) => id === chosen.value) ? [{ value: chosen.value, name: "A dashboard that is gone" }] : []),
  { value: another, name: "Another page …" },
]);
const written = ref(writes.value ? card.to! : "");
const problem = computed(() => (written.value.trim() !== "" && targetFrom(written.value, location.href) === undefined ? "This is no address. It begins with https://, http:// or #/." : ""));

function choose(wanted: string) {
  writes.value = wanted === another;
  written.value = "";
  emit("change", { to: wanted === another || wanted === nothing ? undefined : targetOfBoard(wanted) });
}
function write(event: Event) {
  written.value = (event.target as HTMLInputElement).value;
  emit("change", { to: targetFrom(written.value, location.href) });
}
const nameFrom = (event: Event) => (event.target as HTMLInputElement).value.trim() || undefined;
</script>

<template>
  <div class="details">
    <label>Leads to <ChoiceControl label="Leads to" :choices="choices" :model-value="chosen" @update:model-value="choose" /></label>
    <template v-if="writes">
      <label>Address <input type="text" inputmode="url" spellcheck="false" :value="written" placeholder="https://…" @input="write" /></label>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <p v-else>Copy it from the browser, when it shows what the button is to open. It can be a place in F1 or a page on the web.</p>
    </template>
    <label>Name <input type="text" :maxlength="longestName" :value="card.name ?? ''" :placeholder="usualName" @input="(event) => emit('change', { name: nameFrom(event) })" /></label>
    <button type="button" class="danger" @click="emit('remove')">Remove the page link</button>
  </div>
</template>

<style scoped>
.details {
  display: grid;
  gap: 0.85rem;
  grid-template-columns: minmax(0, 1fr);
}

label {
  display: grid;
  gap: 0.25rem;
}

p {
  color: var(--f1-quiet);
  font-size: 0.85rem;
  margin: 0;
}

.problem {
  color: var(--f1-warning);
}

.danger {
  justify-self: start;
}
</style>
