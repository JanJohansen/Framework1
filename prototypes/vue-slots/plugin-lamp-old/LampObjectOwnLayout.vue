<script setup lang="ts">
import { PropertyEditor, PropertyField } from "@proto/property-editor-sdk";
defineProps<{ object: any }>();
</script>
<template>
  <!-- Uses a layout of its own, and decides where the editor's parts go. -->
  <PropertyEditor :object="object">
    <template #layout>
      <table class="own-layout"><tbody><tr>
        <td>Left: <PropertyField name="brightness" /></td>
        <td>Right: <PropertyField name="name" /></td>
      </tr></tbody></table>
    </template>
  </PropertyEditor>
</template>
