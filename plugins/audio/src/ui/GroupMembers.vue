<script setup lang="ts">
/** Which browsers are in a speaker group. One that is offline stays in it, and can be taken out. */
import { computed } from "vue";
import type { Named, ShownGroup } from "./use-audio.ts";

const { group, browsers, canChange } = defineProps<{ group: ShownGroup; /** Those that are connected. */ browsers: readonly Named[]; canChange: boolean }>();
const emit = defineEmits<{ change: [members: string[]] }>();
const offline = computed(() => group.members.filter((member) => !browsers.some(({ id }) => id === member.id)));
const isMember = (id: string) => group.members.some((member) => member.id === id);
const set = (id: string, isIn: boolean) => emit("change", [...group.members.map((member) => member.id).filter((each) => each !== id), ...(isIn ? [id] : [])]);
</script>

<template>
  <fieldset>
    <legend>Members</legend>
    <template v-if="group.hasAll">
      <span v-for="{ id, name } in group.members" :key="id">{{ name }}</span>
      <span v-if="group.members.length === 0" class="quiet-text">No browser is connected.</span>
    </template>
    <template v-else>
      <label v-for="{ id, name } in browsers" :key="id"><input type="checkbox" :checked="isMember(id)" :disabled="!canChange" @change="set(id, ($event.target as HTMLInputElement).checked)" />{{ name }}</label>
      <label v-for="{ id, name } in offline" :key="id"><input type="checkbox" checked :disabled="!canChange" @change="set(id, false)" />{{ name }}<small>Offline</small></label>
    </template>
  </fieldset>
</template>

<style scoped>
fieldset {
  border: 0;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 5);
  margin: 0;
  min-width: 0;
  padding: 0;
}

legend {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  padding: 0 0 var(--f1-step);
}

label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
}

small,
.quiet-text {
  color: var(--f1-quiet);
}

small {
  font-size: var(--f1-text-small);
}
</style>
