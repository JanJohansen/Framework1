<script setup lang="ts">
/**
 * The look of a node on a card of a dashboard. The look is the same component as in a flow, and gets the same facts about its node. What its slots become on the card is in
 * `CardSlots`. A block shows what the flow that runs has, so a change is seen when it is deployed.
 */
import { computed, type Component } from "vue";
import { NodeTemplate } from "@f1/flow-sdk";
import { provideTemplateInside } from "@f1/sdk/vue";
import { provideCardNode } from "./card-node.ts";
import CardSlots from "./CardSlots.ts";
import { useCardNode } from "./use-card-node.ts";

// A card for another object is another component, since what is followed belongs to it.
const { id, look, name } = defineProps<{ id: string; look: Component; name?: string }>();
const emit = defineEmits<{ failed: [reason: string] }>();
const { node, flowPath, isReady } = useCardNode(id, () => name);

provideTemplateInside(NodeTemplate, CardSlots);
provideCardNode(computed(() => ({ node: node.value, flowPath: flowPath.value })));
</script>

<template>
  <component :is="look" v-if="isReady" :node="node" @failed="(reason: string) => emit('failed', reason)" />
</template>
