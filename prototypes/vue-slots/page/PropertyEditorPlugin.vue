<script setup lang="ts">
import { implementPropertyEditor, implementPropertyField } from "@proto/property-editor-sdk";
import GenericEditor from "./GenericEditor.vue";
import GenericField from "./GenericField.vue";
implementPropertyEditor(GenericEditor);
implementPropertyField(GenericField);
</script>
<template><slot /></template>
