<script setup lang="ts">
/**
 * The left panel of Objects: the search, the filters, and every object that matches, by name. Each has a dot, or a
 * triangle when it is offline, and where it belongs, such as the room it is in. What the user has searched for and chosen is kept by the view, in `list`.
 */
import { computed, nextTick, onMounted, useTemplateRef, watch } from "vue";
import { appFrom, inWords } from "@f1/sdk";
import { FilterChips, Icon, ProgressText, useF1 } from "@f1/sdk/vue";
import { searchHint } from "./filters.ts";
import { placeOf } from "./objects.ts";
import type { ObjectList } from "./use-object-list.ts";

const { list, isLoaded, selected } = defineProps<{ list: ObjectList; isLoaded: boolean; selected?: string }>();
const emit = defineEmits<{ select: [id: string] }>();

const app = appFrom(useF1());
const searched = computed(() => ["name", ...(app.groupBy === undefined ? [] : [inWords(app.groupBy).toLowerCase()]), "type"].join(", "));

/** An object can also be selected with a link or the search in the top bar, and is then perhaps further down. */
const objects = useTemplateRef<HTMLElement>("objects");
async function showSelected() {
  await nextTick();
  objects.value?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
}
watch([() => selected, () => isLoaded], showSelected);
onMounted(showSelected);
</script>

<template>
  <div class="list">
    <header>
      <input v-model="list.search" type="search" aria-label="Search objects" :placeholder="`Search by ${searched} or ID`" :title="searchHint" />
      <FilterChips v-model:chosen="list.chosen" :filters="list.groups" />
      <label v-if="list.systemCount > 0 && !list.limitedTo" class="system" :title="list.mustShowSystem ? 'A search looks in all of them' : 'What F1 and its plugins need to work, such as clients, types and settings'">
        <input type="checkbox" :checked="list.showsSystem || list.mustShowSystem" :disabled="list.mustShowSystem" @change="list.showsSystem = ($event.target as HTMLInputElement).checked" />
        Show system objects ({{ list.systemCount }})
      </label>
      <p v-if="list.limitedTo" class="limited">
        Only the {{ list.count }} of “{{ list.limitedTo }}”. <button type="button" class="quiet" @click="list.showAll()">Show all objects</button>
      </p>
    </header>
    <p v-if="!isLoaded"><ProgressText text="Loading" /></p>
    <p v-else-if="list.count === 0">There are no objects yet.</p>
    <p v-else-if="list.matchCount === 0">No object matches. <button v-if="list.isFiltered" type="button" class="quiet" @click="list.clear()">Clear the search and the filters</button></p>
    <ul v-else ref="objects" class="objects">
      <li v-for="row in list.displayed" :key="row.id" :class="{ offline: !row.online }">
        <button type="button" :title="row.description || undefined" :aria-current="row.id === selected ? 'true' : undefined" @click="emit('select', row.id)">
          <span class="mark"><span class="dot" role="img" :aria-label="row.online ? 'Online' : 'Offline'"><Icon v-if="!row.online" name="warning" /></span></span>
          <span class="names"><span class="name">{{ row.name }}</span><span class="place">{{ row.online ? placeOf(row, app.groupBy) : ["Offline", placeOf(row, app.groupBy)].filter(Boolean).join(" · ") }}</span></span>
        </button>
      </li>
      <li v-if="list.nextCount > 0" class="more"><button type="button" @click="list.showMore()">Show {{ list.nextCount }} more</button></li>
    </ul>
  </div>
</template>

<style scoped>
.list {
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 2.5);
  height: 100%;
}

header {
  display: grid;
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr);
}

[type="search"] {
  width: 100%;
}

.system {
  align-items: center;
  color: var(--f1-quiet);
  cursor: pointer;
  display: flex;
  font-size: var(--f1-text-small);
  gap: calc(var(--f1-step) * 2);
  min-height: 1.5rem;
}

@media (pointer: coarse) {
  .system {
    min-height: var(--f1-control);
  }
}

p {
  color: var(--f1-quiet);
  margin: 0;
}

.quiet {
  color: var(--f1-accent);
  padding-inline: calc(var(--f1-step) * 1.5);
}

/* The list has a scroll bar of its own, at the edge of the panel, so that the search stays where it is. */
.objects {
  border-top: 1px solid var(--f1-line);
  flex: 1;
  list-style: none;
  margin: 0 calc(var(--f1-step) * -3) calc(var(--f1-step) * -3);
  min-height: 0;
  overflow: auto;
  padding: calc(var(--f1-step) * 1.5);
}

.objects button {
  align-items: center;
  background: none;
  border: none;
  display: flex;
  gap: calc(var(--f1-step) * 2.5);
  min-height: max(2.5rem, var(--f1-control));
  padding: calc(var(--f1-step) * 0.5) calc(var(--f1-step) * 2.5);
  text-align: left;
  width: 100%;
}

.objects button:hover {
  background: var(--f1-raised);
}

.objects button[aria-current] {
  background: var(--f1-selected);
}

.mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 1.25rem;
}

.dot {
  background: var(--f1-good);
  border-radius: 50%;
  box-sizing: border-box;
  flex: none;
  height: 0.5rem;
  width: 0.5rem;
}

.offline .dot {
  background: none;
  color: var(--f1-bad);
  height: auto;
  width: auto;
}

.names {
  display: grid;
  line-height: 1.25;
  min-width: 0;
}

.name,
.place {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name {
  font-weight: 550;
}

.place {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

.objects .more button {
  color: var(--f1-accent);
  justify-content: center;
}
</style>
