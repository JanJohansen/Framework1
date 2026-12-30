<script setup lang="ts">
/** The icon of the frame's own at the right end of the top bar, where the user chooses the theme of the page. It is not there when the app has only one. */
import { usePage } from "@f1/sdk/vue";
import ToolButton from "./ToolButton.vue";

const page = usePage();
</script>

<template>
  <ToolButton v-if="page.themes.length > 1" title="Theme" class="themes">
    <template #icon>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" /></svg>
    </template>
    <fieldset>
      <legend>Theme</legend>
      <label v-for="{ key, title } in page.themes" :key="key"><input v-model="page.theme" type="radio" name="theme" :value="key" /> {{ title }}</label>
    </fieldset>
  </ToolButton>
</template>

<style scoped>
fieldset {
  border: none;
  margin: 0;
  padding: 0;
}

legend {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  padding: 0 0 var(--f1-step);
}

label {
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: calc(var(--f1-step) * 2);
}
</style>
