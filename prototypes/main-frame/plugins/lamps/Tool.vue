<script setup lang="ts">
// A second plugin with an icon in the top bar: the lamps that are on, from any view.
import { computed } from "vue";
import { ToolTemplate, useHome } from "../../sdk/index.ts";
const home = useHome();
const on = computed<any[]>(() => home.objects.filter((object: any) => object.types.includes("light@1") && object.outputs.on));
</script>
<template>
  <ToolTemplate title="Lamps that are on">
    <template #icon><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 4v7M7.500 7a7 7 0 1 0 9 0" /></svg></template>
    <h2>Lamps that are on</h2>
    <p v-for="lamp in on" :key="lamp.id" class="row"><span>{{ lamp.name }}</span><input v-model="lamp.outputs.on" type="checkbox" role="switch" :aria-label="lamp.name" /></p>
    <p v-if="!on.length">None.</p>
  </ToolTemplate>
</template>
<style scoped>.row { align-items: center; display: flex; justify-content: space-between; }</style>
