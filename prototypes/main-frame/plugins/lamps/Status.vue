<script setup lang="ts">
import { computed } from "vue";
import { StatusTemplate, useHome } from "../../sdk/index.ts";
const home = useHome();
const on = computed(() => home.objects.filter((object: any) => object.types.includes("light@1") && object.outputs.on).length);
</script>
<template><StatusTemplate>{{ on }} lamps on</StatusTemplate></template>
