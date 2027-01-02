<script setup lang="ts">
/** A card with an object, in the look that a plugin has made for its type, or else in the generic one. The look of a node in a flow is shown by the flow plugin. */
import { computed, ref } from "vue";
import { CardTemplate } from "@f1/dashboard-sdk";
import { NodeOnCard } from "@f1/flow-sdk";
import { chosenLook, provideTemplateInside } from "@f1/sdk/vue";
import type { Card, ObjectCard } from "../types/layout.ts";
import { provideCard } from "./card-frame.ts";
import CardContent from "./CardContent.vue";
import type { CardLook } from "./looks.ts";
import { useCardLooks } from "./use-card-looks.ts";
import { useObject } from "./use-object.ts";

// A card for another object is another component, since what is followed belongs to it.
const { card } = defineProps<{ card: Card & ObjectCard }>();
const shown = useObject(card.object);
const looksOf = useCardLooks();

/** Why a look could not be shown, by its key. */
const failed = ref<Record<string, string>>({});
/** What a plugin has made can have controls, which would only be refused when the object may not be used. */
const look = computed(() => (shown.object.value && shown.whyNotUsed.value === undefined ? (chosenLook(looksOf(shown.object.value), card.look) as CardLook | undefined) : undefined));
const fail = (reason: string) => (failed.value = { ...failed.value, [look.value!.key]: reason });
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
  <NodeOnCard v-if="look?.isOfNode && problem === undefined" :id="card.object" :key="look.key" :look="look.component" :name="card.name" :on-failed="fail" />
  <component :is="look.component" v-else-if="look && problem === undefined" :id="card.object" :key="look.key" @failed="fail" />
  <CardContent v-else />
</template>
