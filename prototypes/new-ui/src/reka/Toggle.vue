<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from "reka-ui";
const value = defineModel<boolean>({ required: true });
defineProps<{ label: string; disabled?: boolean }>();
</script>
<template><SwitchRoot v-model="value" class="toggle" :aria-label="label" :disabled="disabled"><SwitchThumb class="thumb" /></SwitchRoot></template>
<style scoped>
.toggle { background: var(--edge); border-radius: 1rem; flex: none; height: 1.5rem; justify-content: start; min-height: 0; padding: 0.1875rem; width: 2.625rem; }
.toggle[data-state="checked"] { background: var(--fill, var(--accent)); }
.toggle[data-disabled] { cursor: default; opacity: 0.45; }
.thumb { background: #fff; border-radius: 50%; height: 1.125rem; transition: translate 0.15s; width: 1.125rem; }
.thumb[data-state="checked"] { translate: 1.125rem; }
</style>
