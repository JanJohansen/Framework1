<script setup lang="ts">
/** The list in the left panel, of the voices or of the snippets, with a search when there are many, and a button that makes a new one. */
import { computed, ref } from "vue";
import { Icon } from "@f1/sdk/vue";

const { entries } = defineProps<{
  /** What they are together, such as "Voices". */
  label: string;
  entries: readonly { readonly id: string; readonly name: string }[];
  opened?: string;
  /** What the button says, such as "New voice". Without it, there is no button. */
  newText?: string;
  emptyText: string;
}>();
const emit = defineEmits<{ open: [id: string]; new: [] }>();
const search = ref("");
const shown = computed(() => entries.filter(({ name }) => name.toLowerCase().includes(search.value.trim().toLowerCase())));
</script>

<template>
  <div class="names">
    <button v-if="newText" type="button" class="primary with-icon" @click="emit('new')"><Icon name="add" />{{ newText }}</button>
    <input v-if="entries.length > 7" v-model="search" type="search" :aria-label="`Search ${label.toLowerCase()}`" :placeholder="`Search ${label.toLowerCase()}`" />
    <p v-if="entries.length === 0">{{ emptyText }}</p>
    <ul v-else :aria-label="label">
      <li v-for="{ id, name } in shown" :key="id"><button type="button" class="quiet" :aria-current="id === opened" @click="emit('open', id)">{{ name }}</button></li>
    </ul>
  </div>
</template>

<style scoped>
.names {
  display: grid;
  gap: calc(var(--f1-step) * 2.5);
  grid-template-columns: minmax(0, 1fr);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li button {
  overflow-wrap: anywhere;
  text-align: left;
  width: 100%;
}

[aria-current="true"],
[aria-current="true"]:hover:enabled {
  background: var(--f1-selected);
}

p {
  color: var(--f1-quiet);
  margin: 0;
}
</style>
