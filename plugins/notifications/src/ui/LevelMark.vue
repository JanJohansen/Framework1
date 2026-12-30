<script setup lang="ts">
/** The sign of a level, with its name for a screen reader. */
import { computed } from "vue";
import { levelOf } from "@f1/sdk";
import { LevelSign } from "@f1/sdk/vue";

const { level } = defineProps<{ level: string }>();
const described = computed(() => levelOf(level));
</script>

<template>
  <span class="mark"><LevelSign :level="level" :label="described.name" /></span>
</template>

<style scoped>
.mark {
  font-size: var(--f1-text-large);
}
</style>
