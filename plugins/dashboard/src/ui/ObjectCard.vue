<script setup lang="ts">
/** A card with an object, in the look that a plugin has made for its type, or else in the generic one. */
import { computed, ref } from "vue";
import { CardTemplate } from "@f1/dashboard-sdk";
import { chosenLook, looksFor, provideTemplateInside, useFills } from "@f1/sdk/vue";
import type { Card, ObjectCard } from "../types/layout.ts";
import { provideCard } from "./card-frame.ts";
import CardContent from "./CardContent.vue";
import { useObject } from "./use-object.ts";

// A card for another object is another component, since what is followed belongs to it.
const { card } = defineProps<{ card: Card & ObjectCard }>();
const shown = useObject(card.object);
const fills = useFills(CardTemplate);

/** Why a look could not be shown, by its key. */
const failed = ref<Record<string, string>>({});
const look = computed(() => (shown.object.value ? chosenLook(looksFor(shown.object.value.type, shown.object.value.owner, fills.value), card.look) : undefined));
const problem = computed(() => {
  const reason = look.value && failed.value[look.value.key];
  return reason === undefined ? undefined : `“${look.value!.label}” cannot be shown. ${reason}`;
});

provideTemplateInside(CardTemplate, CardContent);
provideCard({
  get card() {
    return card;
  },
  shown,
  get lookProblem() {
    return problem.value;
  },
});
</script>

<template>
  <component :is="look.component" v-if="look && problem === undefined" :id="card.object" :key="look.key" @failed="(reason: string) => (failed = { ...failed, [look!.key]: reason })" />
  <CardContent v-else />
</template>
