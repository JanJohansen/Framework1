<script setup lang="ts">
/**
 * A list of the objects that can come in place of another one, the best first, with a search. It says how many of the links would find a port, for as many
 * as anybody looks at. It is used for a node in a flow, and for the missing devices of a file.
 */
import { computed, reactive, ref, shallowRef, watch } from "vue";
import type { Scope } from "@f1/sdk";
import { ProgressText } from "@f1/sdk/vue";
import { sortedCandidates, type WantedObject } from "./candidates.ts";
import type { Replacement, Ports } from "./replace-object.ts";
import type { useObjectList } from "./use-object-list.ts";

const { f1, objects, wanted, without, links, leftBy } = defineProps<{
  f1: Scope;
  objects: ReturnType<typeof useObjectList>;
  wanted: WantedObject;
  /** The object that is to be replaced. */
  without: string;
  /** How many links it has. */
  links: number;
  /** How many of them would find no port on an object that has these. */
  leftBy(definition: Ports): number;
}>();
const emit = defineEmits<{ choose: [replacement: Replacement] }>();
const search = ref("");
/** How many are described and shown. A search finds the others. */
const most = 40;

const candidates = computed(() => (objects.isLoaded.value ? sortedCandidates(objects.listed.value.filter(({ id }) => id !== without), wanted, search.value, objects.wording) : []));
/** What each object has, once F1 has told it. One that is gone meanwhile has nothing. */
const described = reactive(new Map<string, Ports>());
/** The IDs of those that are shown. They are described first, so that the list does not move while somebody reads it. */
const ready = shallowRef<readonly string[]>();
watch(
  () => candidates.value.slice(0, most).map(({ id }) => id).join("\n"),
  async (joined) => {
    if (!objects.isLoaded.value) return;
    const ids = joined === "" ? [] : joined.split("\n");
    await Promise.all(ids.filter((id) => !described.has(id)).map(async (id) => described.set(id, await f1.describe(id).catch(() => ({})))));
    // Something else can have been searched for meanwhile.
    if (joined === candidates.value.slice(0, most).map(({ id }) => id).join("\n")) ready.value = ids;
  },
  { immediate: true },
);
watch(() => objects.isLoaded.value && candidates.value.length === 0, (isEmpty) => isEmpty && (ready.value = []), { immediate: true });

const shown = computed(() => {
  const byId = new Map(candidates.value.map((candidate) => [candidate.id, candidate]));
  const found = (ready.value ?? []).flatMap((id) => (byId.has(id) ? [{ ...byId.get(id)!, following: links - leftBy(described.get(id)!) }] : []));
  // The order is otherwise as it was.
  found.sort((first, second) => Number(second.isSameType) - Number(first.isSameType) || second.following - first.following);
  return [
    { title: "Same type", entries: found.filter(({ isSameType }) => isSameType) },
    { title: "Others", entries: found.filter(({ isSameType }) => !isSameType) },
  ].filter(({ entries }) => entries.length > 0);
});
const followingText = (following: number) => (links === 0 ? "" : following === links ? (links === 1 ? "The link follows" : `All ${links} links follow`) : following === 0 ? "No link fits" : `${following} of ${links} links follow`);
</script>

<template>
  <div class="picker">
    <input v-model="search" type="search" placeholder="Search objects" aria-label="Search objects" />
    <p v-if="!ready"><ProgressText text="Loading" /></p>
    <p v-else-if="shown.length === 0">None found</p>
    <div v-else class="found">
      <section v-for="{ title, entries } in shown" :key="title" :aria-label="title">
        <h3>{{ title }}</h3>
        <button v-for="{ id, name, detail, following } in entries" :key="id" type="button" class="quiet entry" :title="id" @click="emit('choose', { object: id, name, definition: described.get(id)! })">
          <span class="names"><strong>{{ name }}</strong><small>{{ detail }}</small></span>
          <small :class="{ all: following === links, none: following === 0 }">{{ followingText(following) }}</small>
        </button>
      </section>
      <p v-if="candidates.length > most">And {{ candidates.length - most }} more. Search to find them</p>
    </div>
  </div>
</template>

<style scoped>
.picker,
section {
  display: grid;
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr);
}

section {
  gap: 0;
}

.found {
  display: grid;
  gap: calc(var(--f1-step) * 2.5);
  grid-template-columns: minmax(0, 1fr);
  max-height: min(24rem, 50dvh);
  overflow: auto;
}

h3 {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: 500;
  margin: 0 0 var(--f1-step) calc(var(--f1-step) * 1.5);
}

.entry {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 3);
  height: auto;
  justify-content: space-between;
  padding: var(--f1-step) calc(var(--f1-step) * 1.5);
  text-align: left;
}

.names {
  display: grid;
  min-width: 0;
  overflow-wrap: anywhere;
}

strong {
  font-weight: 500;
}

small,
p {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  margin: 0;
}

.entry > small {
  flex: none;
}

.all {
  color: var(--f1-good);
}

.none {
  color: var(--f1-warning);
}
</style>
