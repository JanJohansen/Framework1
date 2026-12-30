<script setup lang="ts">
/** The headline of the panel, which is also where the name is changed: the pencil makes a field of it. Enter and leaving the field save it, and Escape does not. */
import { Icon } from "@f1/sdk/vue";
import { nextTick, ref, useTemplateRef } from "vue";

const { title, what, canEdit } = defineProps<{ title: string; /** What has the name, such as "node". */ what: string; canEdit: boolean }>();
const emit = defineEmits<{ rename: [name: string] }>();
const isEditing = ref(false);
const field = useTemplateRef("field");
const pencil = useTemplateRef("pencil");

async function begin() {
  isEditing.value = true;
  await nextTick();
  field.value!.select();
}
/** The field is also left when it goes away, and that must not save again. */
function leave(isSaved: boolean) {
  if (!isEditing.value || !field.value) return;
  const name = field.value.value.trim();
  isEditing.value = false;
  if (isSaved && name !== title) emit("rename", name);
}
/** By the keyboard, which goes on at the pencil. The same Enter must not press it. */
async function finish(isSaved: boolean) {
  leave(isSaved);
  await nextTick();
  pencil.value?.focus();
}
</script>

<template>
  <div class="title">
    <slot name="before" />
    <input v-if="isEditing" ref="field" type="text" :aria-label="`Name of the ${what}`" :value="title" @keydown.enter.prevent="finish(true)" @keydown.esc.stop="finish(false)" @blur="leave(true)" />
    <template v-else>
      <h2>{{ title }}</h2>
      <button v-if="canEdit" ref="pencil" type="button" class="quiet" :title="`Change the name of the ${what}`" :aria-label="`Change the name of the ${what}`" @click="begin">
        <Icon name="rename" />
      </button>
    </template>
  </div>
</template>

<style scoped>
.title {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 1.5);
  min-height: var(--f1-control);
}

h2 {
  font-size: var(--f1-text-title);
  font-weight: 700;
  line-height: 1.25;
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}

button {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex: none;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0;
}

input {
  flex: 1;
  font-size: var(--f1-text-large);
  font-weight: 650;
  min-width: 0;
}
</style>
