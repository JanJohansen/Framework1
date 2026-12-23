<script setup lang="ts">
// Finds any object from any view, and opens it in the Explorer.
import { ToolTemplate } from "../../sdk/index.ts";
import SearchBox from "./SearchBox.vue";
</script>
<template>
  <ToolTemplate title="Search all objects">
    <template #icon><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.500 4.500" /></svg></template>
    <template #default="{ close }"><SearchBox @done="close" /></template>
  </ToolTemplate>
</template>
