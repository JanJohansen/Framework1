<script setup lang="ts">
/** A line in the box of an audio instance: what one of its ports is linked to that is no audio object, as a link to it. It lights up for a moment when something goes through, as the lines of the drawing do. */
import { onScopeDispose, ref, watch } from "vue";
import type { OverviewRow } from "./overview.ts";

const { row } = defineProps<{ row: OverviewRow }>();
const emit = defineEmits<{ open: [] }>();

/** In milliseconds, as for a line. */
const litTime = 700;
const isLit = ref(false);
let ending: ReturnType<typeof setTimeout> | undefined;
watch(() => row.carriedAt, (now, before) => {
  // What went through before the drawing was opened is not something that happens now.
  if (now === undefined || before === undefined) return;
  isLit.value = true;
  clearTimeout(ending);
  ending = setTimeout(() => (isLit.value = false), litTime);
});
onScopeDispose(() => clearTimeout(ending));
</script>

<template>
  <button type="button" class="row" :class="{ lit: isLit || row.isActive, wrong: row.problem }" :data-row="row.id" :title="[row.text, row.title, row.problem].filter(Boolean).join('\n')" @click="emit('open')">{{ row.text }}</button>
</template>

<style scoped>
.row {
  background: none;
  border: 0;
  border-radius: 0;
  color: var(--f1-accent);
  display: block;
  font-size: var(--f1-text-small);
  font-weight: 400;
  height: 22px;
  left: 0;
  line-height: 22px;
  min-height: 0;
  overflow: hidden;
  padding: 0 calc(var(--f1-step) * 3.5);
  position: absolute;
  text-align: left;
  text-overflow: ellipsis;
  translate: 0 -50%;
  white-space: nowrap;
  width: 100%;
}

.row:hover {
  text-decoration: underline;
}

.row.lit {
  background: color-mix(in srgb, var(--f1-event) 30%, transparent);
  color: var(--f1-text);
}

.row.wrong {
  color: var(--f1-bad);
}
</style>
