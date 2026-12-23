<script setup lang="ts">
import { implementNodeFrame } from "@proto/flow-sdk";
import { provide, toRef } from "vue";
const properties = defineProps<{ look: any; selected: boolean }>();
implementNodeFrame(properties.look);
provide("selected", toRef(properties, "selected"));
</script>
<template><slot /></template>
