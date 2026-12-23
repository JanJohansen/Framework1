<script setup lang="ts">
/** What the page provides around the slots of `f1.view@1`. The title is shown in the top bar. */
import { inject, watchEffect } from "vue";
import { TemplateSlot } from "@f1/sdk/vue";
import { frameKey, pluginKey } from "./places.ts";

const { title } = defineProps<{ title: string }>();
const { viewTitles } = inject(frameKey)!;
const plugin = inject(pluginKey)!;
watchEffect(() => viewTitles.set(plugin, title));
</script>

<template>
  <TemplateSlot as="div" class="content" data-frame :data-plugin="plugin" :content="$slots.default" />
</template>

<style scoped>
.content {
  padding: 0.75rem 1rem;
}
</style>
