<script setup lang="ts">
/** What the page provides around the slot of `f1.status@1`: a place in the footer. */
import { TemplateSlot, usePluginName } from "@f1/sdk/vue";

const plugin = usePluginName()!;
</script>

<template>
  <TemplateSlot as="span" data-frame :data-plugin="plugin" :content="$slots.default" />
</template>
