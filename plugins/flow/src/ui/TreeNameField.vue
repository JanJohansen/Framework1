<script setup lang="ts">
/** Where the name of a flow or a heading is written, in the tree. Enter is the same as the button, and Escape leaves everything as it was. */
import { onMounted, ref, useTemplateRef } from "vue";

const { value = "" } = defineProps<{ label: string; button: string; value?: string; isBusy: boolean }>();
const emit = defineEmits<{ done: [name: string]; cancel: [] }>();
const name = ref(value);
const field = useTemplateRef("field");
onMounted(() => field.value!.select());
</script>

<template>
  <form @submit.prevent="name.trim() && emit('done', name.trim())" @keydown.esc.stop="emit('cancel')">
    <input ref="field" v-model="name" type="text" maxlength="80" :aria-label="label" :placeholder="label" />
    <button type="submit" class="primary" :disabled="isBusy || !name.trim()">{{ button }}</button>
    <button type="button" class="quiet" aria-label="Cancel" title="Cancel" @click="emit('cancel')">✕</button>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: 0.25rem;
  grid-template-columns: minmax(0, 1fr) auto auto;
}
</style>
