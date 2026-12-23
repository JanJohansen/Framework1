<script setup lang="ts">
/** What the page provides around the slots of `f1.view@1`. */
import { TemplateSlot } from "@f1/sdk/vue";

defineProps<{ title: string }>();
</script>

<template>
  <article>
    <h1>{{ title }}</h1>
    <TemplateSlot :content="$slots.default" />
  </article>
</template>
