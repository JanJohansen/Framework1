<script setup lang="ts">
/** Not a part of the design: it switches what is still open. */
import { ref } from "vue";
import { settings } from "./settings.ts";

const isOpen = ref(innerWidth > 760);
const choices = [
  { key: "cards", label: "Cards", options: { types: "One for each port type", sides: "Only inputs and outputs" } },
  { key: "colours", label: "Colours", options: { dark: "Dark", light: "Light" } },
] as const;
</script>

<template>
  <aside class="bar" aria-label="Prototype">
    <button type="button" class="bar-title" :aria-expanded="isOpen" @click="isOpen = !isOpen">Prototype {{ isOpen ? "×" : "↑" }}</button>
    <template v-if="isOpen">
      <span v-for="{ key, label, options } in choices" :key="key" class="bar-choice">{{ label }}
        <span class="bar-options"><button v-for="(text, value) in options" :key="value" type="button" :aria-pressed="settings[key] === value" @click="(settings as Record<string, string>)[key] = value">{{ text }}</button></span>
      </span>
    </template>
  </aside>
</template>
