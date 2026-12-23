<script setup lang="ts">
import { provide } from "vue";
import Field from "./GenericField.vue";
const properties = defineProps<{ object: any }>();
provide("edited-object", properties.object);
const update = (name: string) => (value: unknown) => (properties.object[name] = value);
</script>
<template>
  <form class="editor" @submit.prevent>
    <slot name="layout">
      <div v-for="(value, name) in object" :key="name" class="row">
        {{ name }}: <slot :name="`field-${name}`" :value="value" :update="update(String(name))"><Field :name="String(name)" /></slot>
      </div>
    </slot>
  </form>
</template>
