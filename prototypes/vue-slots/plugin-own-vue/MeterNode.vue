<script setup lang="ts">
import { computed } from "vue";
import { NodeTemplate } from "@proto/flow-sdk";
const properties = defineProps<{ object: any }>();
const rounded = computed(() => Math.round(properties.object.power));
</script>
<template>
  <NodeTemplate>
    <template #title>Meter: {{ object.name }}</template>
    <template #body><meter min="0" max="100" :value="rounded" /> <span class="power">{{ rounded }} W</span></template>
  </NodeTemplate>
</template>
