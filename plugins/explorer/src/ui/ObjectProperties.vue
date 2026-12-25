<script setup lang="ts">
/**
 * An object as the Explorer shows it, inside the UI of another plugin. This is what `ObjectProperties` of the Explorer SDK shows. The history of an output opens
 * over the page, and what leads somewhere else opens the Explorer there, since the web address belongs to the other plugin.
 */
import { shallowRef, watch } from "vue";
import { useOpenView } from "@f1/sdk/vue";
import type { HistoryPlace } from "./history.ts";
import { itemOf, pathOf } from "./location.ts";
import ObjectDetails from "./ObjectDetails.vue";
import { useObjects } from "./use-objects.ts";

const { id } = defineProps<{ id: string }>();
const { rows } = useObjects();
const openView = useOpenView();
const history = shallowRef<HistoryPlace>();
watch(() => id, () => (history.value = undefined));

const open = (selected: string) => openView("explorer", selected);
</script>

<template>
  <ObjectDetails
    :id="id"
    :key="id"
    is-inside
    :rows="rows"
    :history="history"
    @change-history="(place) => (history = place)"
    @select="open"
    @show-all="open(id)"
    @show-in-architecture="(shown) => openView('explorer', pathOf({ part: 'architecture', selection: itemOf(shown) }))"
  />
</template>
