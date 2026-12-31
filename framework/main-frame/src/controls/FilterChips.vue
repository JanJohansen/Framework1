<script setup lang="ts">
/**
 * What the page provides for `FilterChips` of the SDK: the filters of a list as a row of chips. The first ones and those that are used are seen, and the rest are behind a button. On a phone, the row
 * is moved sideways.
 */
import { computed, ref } from "vue";
import type { ChosenFilters, Filter } from "@f1/sdk/vue";
import FilterChip from "./FilterChip.vue";
import { chipsOf, toggled } from "./filter-chips.ts";

const { filters, chosen } = defineProps<{ filters: readonly Filter[]; chosen: ChosenFilters }>();
const emit = defineEmits<{ "update:chosen": [chosen: ChosenFilters] }>();

const chips = computed(() => chipsOf(filters, chosen));
const showsAll = ref(false);
/** In the order that they were given, so that none moves while its menu is open. */
const shown = computed(() => (showsAll.value ? [...chips.value.always, ...chips.value.more].sort((first, second) => filters.indexOf(first.filter) - filters.indexOf(second.filter)) : chips.value.always));
const usedCount = computed(() => Object.values(chosen).filter((values) => values.length > 0).length);

function clear(key: string) {
  const { [key]: _before, ...others } = chosen;
  emit("update:chosen", others);
}
</script>

<template>
  <div v-if="shown.length > 0" class="filter-chips" data-frame role="group" aria-label="Filters">
    <FilterChip v-for="chip in shown" :key="chip.filter.key" :filter="chip.filter" :chosen="chip.chosen" @toggle="(value) => emit('update:chosen', toggled(chip.filter, chosen, value))" @clear="clear(chip.filter.key)" />
    <button v-if="chips.more.length > 0" type="button" class="quiet more" :aria-expanded="showsAll" @click="showsAll = !showsAll">{{ showsAll ? "Fewer filters" : "More filters" }}</button>
    <button v-if="usedCount > 1" type="button" class="quiet clear" @click="emit('update:chosen', {})">Clear all</button>
  </div>
</template>

<style scoped>
.filter-chips {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 1.5);
  min-width: 0;
}

.more,
.clear {
  color: var(--f1-accent);
  flex: none;
  padding-inline: calc(var(--f1-step) * 1.5);
}

/* There, the list has more use for the height. */
@media (max-width: 700px) {
  .filter-chips {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
  }
}
</style>
