<script setup lang="ts">
import { provideNodeTemplate, providePort } from "@proto/flow-sdk";
import FlowPort from "./FlowPort.vue";
import { provide, toRef } from "vue";
const properties = defineProps<{ look: any; selected: boolean }>();
provideNodeTemplate(properties.look);
providePort(FlowPort);
provide("selected", toRef(properties, "selected"));
</script>
<template><slot /></template>
