<script setup lang="ts">
/** Not a part of the design: it switches between the variants of the prototype. */
import { ref } from "vue";
import { settings } from "./settings.ts";

const isOpen = ref(innerWidth > 760);
const choices = [
  { key: "layout", label: "Layout", options: { rows: "One row per thing", cards: "In and out apart" } },
  { key: "kit", label: "Controls", options: { own: "Our own", reka: "Reka UI" } },
  { key: "descriptions", label: "Descriptions", options: { below: "Below", hover: "On hover" } },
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
