<script setup lang="ts">
/** A button in the lists of Admin that is only an icon, with a text when it is pointed at. */
const { icon, title, label } = defineProps<{
  icon: keyof typeof pictures;
  /** What is seen when it is pointed at. */
  title: string;
  /** What a screen reader reads, which also says what the button is for, such as "Remove Home Assistant". */
  label: string;
}>();
</script>

<script lang="ts">
/** The path of each icon, in a square of 24. */
const pictures = {
  configure: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5M8 14.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5",
  add: "M12 5v14M5 12h14",
  rename: "M4 20l1-5L16 4l4 4L9 19z",
  remove: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
};
</script>

<template>
  <button type="button" class="quiet" :aria-label="label" :title="title">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="pictures[icon]" /></svg>
  </button>
</template>

<style scoped>
button {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex: none;
  justify-content: center;
  padding: 0;
  width: var(--f1-control);
}

button:hover:enabled {
  color: var(--f1-text);
}
</style>
