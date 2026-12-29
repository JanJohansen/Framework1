<script setup lang="ts">
/** What the main frame provides around the slots of `f1.tool@1`: an icon in the top bar, and the small window that it opens. */
import { TemplateSlot, useTemplateUser } from "@f1/sdk/vue";
import ToolButton from "./ToolButton.vue";

const { title } = defineProps<{ title: string }>();
const plugin = useTemplateUser();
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
