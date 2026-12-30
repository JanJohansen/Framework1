<script setup lang="ts">
/** Where the user says what a new script type is called, and what it is listed under. */
import { onMounted, ref, useId, useTemplateRef } from "vue";

const { value } = defineProps<{ value: string; categories: readonly string[]; isBusy: boolean }>();
const emit = defineEmits<{ done: [name: string, category: string]; cancel: [] }>();
const name = ref(value);
const category = ref("Script");
const id = useId();
const field = useTemplateRef("field");
onMounted(() => field.value!.select());
</script>

<template>
  <form aria-label="New script type" @submit.prevent="emit('done', name.trim(), category.trim())" @keydown.esc.stop="emit('cancel')">
    <label :for="`${id}-name`">Name of the type</label>
    <input :id="`${id}-name`" ref="field" v-model="name" type="text" maxlength="80" placeholder="Such as Average" />
    <label :for="`${id}-category`">Category</label>
    <input :id="`${id}-category`" v-model="category" type="text" maxlength="40" :list="`${id}-categories`" />
    <datalist :id="`${id}-categories`"><option v-for="each in categories" :key="each" :value="each"></option></datalist>
    <div class="choices">
      <button type="submit" class="primary" :disabled="isBusy || !name.trim() || !category.trim()">Make the type</button>
      <button type="button" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: var(--f1-step);
}

label {
  font-size: var(--f1-text-normal);
  font-weight: 500;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
  margin-top: calc(var(--f1-step) * 1.5);
}
</style>
