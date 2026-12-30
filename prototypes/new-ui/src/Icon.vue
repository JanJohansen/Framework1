<script setup lang="ts">
import { icons } from "./icons";
defineProps<{ name: string }>();
</script>
<template><svg class="icon" viewBox="0 0 24 24" width="1.25em" height="1.25em" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="icons[name]" /></template>
