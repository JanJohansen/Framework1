<script setup lang="ts">
import { PropertyEditor } from "@proto/property-editor-sdk";
defineProps<{ object: any }>();
</script>
<template>
  <!-- Replaces one field. The editor makes all the others. -->
  <PropertyEditor :object="object">
    <template #field-brightness="{ value, update }">
      <input class="slider" type="range" :value="value" @input="update(Number(($event.target as HTMLInputElement).value))" />
    </template>
  </PropertyEditor>
</template>
