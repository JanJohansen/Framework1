<script setup lang="ts">
/** The icon of the frame's own at the right end of the top bar, where the user chooses the colours of the page. */
import { usePage, type Colours } from "@f1/sdk/vue";
import ToolButton from "./ToolButton.vue";

const page = usePage();
const choices: readonly { value: Colours; text: string }[] = [
  { value: "dark", text: "Dark" },
  { value: "light", text: "Light" },
  { value: "device", text: "As the device" },
];
</script>

<template>
  <ToolButton title="Colours" class="colours">
    <template #icon>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" /></svg>
    </template>
    <fieldset>
      <legend>Colours</legend>
      <label v-for="{ value, text } in choices" :key="value"><input v-model="page.colours" type="radio" name="colours" :value="value" /> {{ text }}</label>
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
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0 0 0.35rem;
}

label {
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: var(--f1-space);
}
</style>
