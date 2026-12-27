<script setup lang="ts">
/** What a part of Admin that belongs to another plugin is shown in. This is what `AdminPartTemplate` shows. */
import { TemplateSlot } from "@f1/sdk/vue";

defineProps<{ title: string }>();
</script>

<template>
  <section class="card" :aria-label="title">
    <h2 class="card-heading">{{ title }}</h2>
    <TemplateSlot as="div" class="inside" :content="$slots.default" />
  </section>
</template>

<style scoped>
section {
  margin: 1rem auto 0;
  max-width: 60rem;
}

.inside {
  padding: 0.75rem 1rem;
}
</style>
