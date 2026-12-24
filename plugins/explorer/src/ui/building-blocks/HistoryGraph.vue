<script setup lang="ts">
/** The history of an output up to now, without a window around it. It is `HistoryGraph` for the plugins. */
import { computed, shallowRef, watch } from "vue";
import { addressOfOutput } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { pictureOf, type HistoryRange } from "../history.ts";
import HistoryPicture from "../HistoryPicture.vue";
import { labelOf, portsOf, type PortLine } from "../object-details.ts";
import { useHistory } from "../use-history.ts";
import { useShownObject } from "../use-shown-object.ts";

const { output, range = "day", object } = defineProps<{ output: string; range?: HistoryRange; object?: string }>();
const f1 = useF1();
const shownObject = useShownObject();
const id = computed(() => object ?? shownObject.id);

/** The outputs of another object, which have to be asked for. */
const others = shallowRef<readonly PortLine[]>([]);
watch(
  id,
  async (asked) => {
    others.value = [];
    if (asked === shownObject.id) return;
    const described = await f1.describe(asked).catch(() => undefined);
    if (described && asked === id.value) others.value = portsOf(described, undefined).outputs;
  },
  { immediate: true },
);
const port = computed(() => (id.value === shownObject.id ? shownObject.allOutputs : others.value).find(({ name }) => name === output) ?? { name: output, label: labelOf(output), isEvent: false });

const { shown, isLoading, failure } = useHistory(f1, () => addressOfOutput(id.value, output), () => ({ port: output, range }));
const picture = computed(() => pictureOf(port.value, shown.value));
</script>

<template>
  <div class="history" :aria-busy="isLoading"><HistoryPicture :port="port" :shown="shown" :picture="picture" :failure="failure" /></div>
</template>

<style scoped>
/* A long list scrolls by itself, and a graph has all the width there is. */
.history {
  max-height: 24rem;
  min-width: 0;
  overflow: auto;
}
</style>
