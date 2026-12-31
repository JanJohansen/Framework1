<script setup lang="ts">
/** What the main frame provides around the slot of `f1.status@1`: a place in the footer. */
import { TemplateSlot, useTemplateUser } from "@f1/sdk/vue";

const { isProblem } = defineProps<{ isProblem?: boolean }>();
const plugin = useTemplateUser();
</script>

<template>
  <TemplateSlot as="span" data-frame :class="{ problem: isProblem }" :data-plugin="plugin" :content="$slots.default" />
</template>
