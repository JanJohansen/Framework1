<script setup lang="ts">
import { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from "reka-ui";
import Icon from "../Icon.vue";
/** `prefix` is what is chosen, such as "Room". */
defineProps<{ label: string; choices: readonly string[]; prefix?: string }>();
const value = defineModel<string>({ required: true });
</script>
<template>
  <SelectRoot v-model="value">
    <SelectTrigger class="choice" :aria-label="label"><small v-if="prefix">{{ prefix }}</small><SelectValue /><Icon name="down" /></SelectTrigger>
    <SelectPortal><SelectContent class="above" position="popper" :side-offset="6" style="max-height: 20rem"><SelectViewport><SelectItem v-for="each in choices" :key="each" :value="each"><SelectItemText>{{ each }}</SelectItemText></SelectItem></SelectViewport></SelectContent></SelectPortal>
  </SelectRoot>
</template>
<style scoped>
.choice { min-width: 0; padding-right: 0.5rem; }
.choice :deep(span) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.choice .icon { color: var(--quiet); margin-left: auto; }
</style>
