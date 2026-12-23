<script setup lang="ts">
/** What the page provides around the slot of `f1.status@1`: a place in the footer. */
import { inject } from "vue";
import { TemplateSlot } from "@f1/sdk/vue";
import { pluginKey } from "./places.ts";

const plugin = inject(pluginKey)!;
</script>

<template>
  <TemplateSlot as="span" data-frame :data-plugin="plugin" :content="$slots.default" />
</template>
