<script setup lang="ts">
/** What the page provides for `ProblemText` of the SDK. */
import { computed } from "vue";
import { TemplateSlot, usePluginName } from "@f1/sdk/vue";
import Icon from "./Icon.vue";

const { text } = defineProps<{ title?: string; text?: string | readonly string[] }>();
const lines = computed(() => (text === undefined ? [] : typeof text === "string" ? [text] : text));
const plugin = usePluginName();
</script>

<template>
  <div class="problem-text" data-frame role="alert">
    <Icon class="triangle" name="warning" />
    <div class="what">
      <strong v-if="title">{{ title }}</strong>
      <span v-for="line in lines" :key="line" class="line">{{ line }}</span>
      <TemplateSlot as="div" data-frame :data-plugin="plugin" :content="$slots.default" />
    </div>
  </div>
</template>

<style scoped>
.problem-text {
  align-items: center;
  background: color-mix(in oklab, var(--f1-bad) 17%, var(--f1-card));
  border-left: 4px solid var(--f1-bad);
  border-radius: var(--f1-radius);
  display: flex;
  gap: calc(var(--f1-step) * 3);
  overflow-wrap: anywhere;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
}

.triangle {
  color: var(--f1-bad);
  flex: none;
  height: 2rem;
  width: 2rem;
}

.what {
  flex: 1;
  min-width: 0;
}

strong,
.line {
  display: block;
  font-weight: 600;
}

.line {
  color: var(--f1-bad);
  white-space: pre-line;
}
</style>
