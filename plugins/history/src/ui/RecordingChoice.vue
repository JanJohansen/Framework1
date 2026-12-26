<script setup lang="ts">
/** The list where one chooses whether something is recorded. An empty choice means that nothing is chosen here, and `otherwise` says what applies then. Somebody who cannot choose reads it. */
const { chosen } = defineProps<{ label: string; chosen: boolean | undefined; otherwise: string; canChange: boolean; isBusy: boolean }>();
const emit = defineEmits<{ choose: [isRecorded: boolean | null] }>();

const textOf = (chosen: boolean | undefined) => (chosen === undefined ? "" : String(chosen));

function choose(event: Event) {
  const list = event.target as HTMLSelectElement;
  emit("choose", list.value === "" ? null : list.value === "true");
  // It shows what F1 has, which is only changed when F1 has accepted it.
  list.value = textOf(chosen);
}
</script>

<template>
  <select v-if="canChange" :aria-label="label" :value="textOf(chosen)" :disabled="isBusy" @change="choose">
    <option value="">{{ otherwise }}</option>
    <option value="true">Recorded</option>
    <option value="false">Not recorded</option>
  </select>
  <span v-else>{{ chosen === undefined ? otherwise : chosen ? "Recorded" : "Not recorded" }}</span>
</template>

<style scoped>
select {
  max-width: 100%;
}
</style>
