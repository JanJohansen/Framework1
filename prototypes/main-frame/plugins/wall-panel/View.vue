<script setup lang="ts">
// A plugin that wants nothing of the common look. Its styles are careless on purpose: they are not scoped.
import { computed } from "vue";
import { useHome, ViewTemplate } from "../../sdk/index.ts";
const home = useHome();
const lamps = computed<any[]>(() => home.objects.filter((object: any) => object.types.includes("light@1")));
</script>

<template>
  <ViewTemplate edge-to-edge title="A plugin with a look of its own">
    <template #toolbar><button class="usual">Plain button, changed by the plugin</button></template>
    <div data-own-look class="wall">
      <button v-for="lamp in lamps" :key="lamp.id" :class="{ lit: lamp.outputs.on }" @click="lamp.outputs.on = !lamp.outputs.on">{{ lamp.name }}</button>
    </div>
  </ViewTemplate>
</template>

<style>
button { background: #ff5ca8; }
.wall { background: linear-gradient(160deg, #241046, #0c2b4b); display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); box-sizing: border-box; min-height: 100%; padding: 1.5rem; }
.wall { align-content: start; }
.wall button { aspect-ratio: 1; background: #ffffff14; border: 0; border-radius: 1.6rem; color: white; cursor: pointer; font: 600 1rem Georgia, serif; }
.wall button.lit { background: #ffc857; color: #2b1a00; }
</style>
