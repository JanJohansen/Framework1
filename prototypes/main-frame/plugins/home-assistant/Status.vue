<script setup lang="ts">
import { computed } from "vue";
import { StatusTemplate, useHome } from "../../sdk/index.ts";
const home = useHome();
const power = computed(() => home.objects.find(({ id }: any) => id.endsWith("sensor.power")).outputs.value);
</script>
<template><StatusTemplate>Home Assistant: {{ power }} W</StatusTemplate></template>
