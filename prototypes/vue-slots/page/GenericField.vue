<script setup lang="ts">
import { inject } from "vue";
defineProps<{ name: string }>();
const object = inject<any>("edited-object");
</script>
<template><input class="generic" :data-name="name" :value="object[name]" @input="object[name] = ($event.target as HTMLInputElement).value" /></template>
