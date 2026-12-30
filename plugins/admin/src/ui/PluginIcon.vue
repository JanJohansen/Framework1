<script setup lang="ts">
/** The icon of a plugin, or an empty place of the same size, so that the names stay in line. It says nothing that the name beside it does not say. */
defineProps<{ icon?: string }>();
</script>

<template>
  <img v-if="icon" :src="icon" alt="" width="28" height="28" />
  <span v-else class="none" aria-hidden="true" />
</template>

<style scoped>
img,
.none {
  flex: none;
  height: 28px;
  object-fit: contain;
  width: 28px;
}

.none {
  border: 1px dashed var(--f1-border);
  border-radius: var(--f1-radius);
  box-sizing: border-box;
}
</style>
