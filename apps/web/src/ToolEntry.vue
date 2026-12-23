<script setup lang="ts">
/** What the page provides around the slots of `f1.tool@1`: an icon in the top bar, and the small window that it opens. */
import { inject } from "vue";
import { TemplateSlot } from "@f1/sdk/vue";
import { pluginKey } from "./places.ts";
import ToolButton from "./ToolButton.vue";

const { title } = defineProps<{ title: string }>();
const plugin = inject(pluginKey)!;
</script>

<template>
  <ToolButton data-frame :title="title">
    <template #icon>
      <TemplateSlot as="span" class="icon" :data-plugin="plugin" :content="$slots.icon">{{ title.slice(0, 1) }}</TemplateSlot>
    </template>
    <template #default="{ close }"><TemplateSlot as="div" :data-plugin="plugin" :content="$slots.default" :data="{ close }" /></template>
  </ToolButton>
</template>

<style scoped>
.icon {
  display: flex;
}
</style>
