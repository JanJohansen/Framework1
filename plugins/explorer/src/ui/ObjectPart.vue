<script setup lang="ts">
/**
 * A part of the selected object that is closed until the user opens it, such as its configuration. The slot tells whether it is open, so that
 * what costs something, such as a subscription, can wait until then. `count` is how many things are in it, and is left out when there are none.
 */
import { ref } from "vue";

defineProps<{ title: string; count?: number }>();
const isOpen = defineModel<boolean>("open", { default: false });
/** The browser opens and closes it, and only tells about it afterwards. */
const part = ref<HTMLDetailsElement>();
</script>

<template>
  <details ref="part" class="card" :aria-label="title" @toggle="isOpen = part?.open ?? false">
    <summary>{{ title }}<span v-if="count" class="count">{{ count }}</span></summary>
    <div class="content"><slot :is-open="isOpen" /></div>
  </details>
</template>

<style scoped>
summary {
  align-items: center;
  border-radius: 0.8rem;
  cursor: pointer;
  display: flex;
  font-weight: 550;
  gap: 0.5rem;
  list-style: none;
  min-height: max(2.75rem, var(--f1-control));
  padding: 0 1rem;
}

summary::-webkit-details-marker {
  display: none;
}

summary::before {
  color: var(--f1-quiet);
  content: "▸";
  width: 0.8rem;
}

[open] > summary::before {
  content: "▾";
}

.count {
  background: var(--f1-raised);
  border-radius: 2rem;
  box-sizing: border-box;
  color: var(--f1-quiet);
  font-size: 0.75rem;
  font-weight: normal;
  min-width: 1.4rem;
  padding: 0 0.4rem;
  text-align: center;
}

/* What opens in it, such as the menu of a colour, is above the parts after it. */
.card:focus-within {
  position: relative;
  z-index: 1;
}
</style>
