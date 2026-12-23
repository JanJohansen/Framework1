<script setup lang="ts">
// Versions C and D. The bar of B across the whole page, and below it flat panels that touch each other.
import PanelButton from "./PanelButton.vue";
import Splitter from "./Splitter.vue";
import { usePanels, viewEvents, viewProps } from "./panels.ts";
const props = defineProps(viewProps);
const emit = defineEmits(viewEvents);
const { panels, leftOpen, rightOpen } = usePanels(props, emit);
</script>

<template>
  <div class="view">
    <Teleport defer to="#top-bar">
      <PanelButton v-if="$slots.left" v-model="leftOpen" side="left" />
      <h1>{{ title }}</h1>
      <div class="toolbar" :data-plugin="plugin"><slot name="toolbar" /></div>
      <PanelButton v-if="$slots.right" v-model="rightOpen" side="right" />
    </Teleport>
    <aside v-if="$slots.left && leftOpen" class="panel left" :style="{ width: `${panels.left.size}px` }">
      <header>{{ leftTitle }}<PanelButton v-model="leftOpen" class="only-narrow" side="left" /></header>
      <div class="scroll" :data-plugin="plugin"><slot name="left" /></div>
    </aside>
    <Splitter v-if="$slots.left && leftOpen" v-model="panels.left.size" class="only-wide" side="left" :usual="230" @collapse="leftOpen = false" />
    <main><div class="scroll" :class="{ edge: edgeToEdge }" :data-plugin="plugin"><slot /></div></main>
    <Splitter v-if="$slots.right && rightOpen" v-model="panels.right.size" class="only-wide" side="right" :usual="300" @collapse="rightOpen = false" />
    <aside v-if="$slots.right && rightOpen" class="panel right" :style="{ width: `${panels.right.size}px` }">
      <header>{{ rightTitle }}<PanelButton v-model="rightOpen" class="only-narrow" side="right" /></header>
      <div class="scroll" :data-plugin="plugin"><slot name="right" /></div>
    </aside>
    <Teleport v-if="$slots.footer" defer to="#view-footer"><span :data-plugin="plugin"><slot name="footer" /></span></Teleport>
  </div>
</template>

<style scoped>
.view { display: flex; height: 100%; min-width: 0; }
main { background: var(--f1-surface); display: flex; flex: 1; flex-direction: column; min-width: 0; }
.panel { background: var(--f1-background); box-sizing: border-box; display: flex; flex: none; flex-direction: column; min-width: 0; }
.left { border-right: var(--f1-panel-line, 1px solid var(--f1-border)); }
.right { border-left: var(--f1-panel-line, 1px solid var(--f1-border)); }
.panel > header { align-items: center; color: var(--f1-quiet); display: flex; font-size: 0.8rem; font-weight: 600; justify-content: space-between; padding: 0.75rem 0.75rem 0; }
h1 { font-size: 1.05rem; font-weight: 600; margin: 0; white-space: nowrap; }
.toolbar { display: flex; flex: 1; gap: var(--f1-space); justify-content: flex-end; min-width: 0; }
.scroll { flex: 1; overflow: auto; padding: 0.75rem; }
.edge { padding: 0; }
.only-narrow { display: none; }
@media (max-width: 700px) {
  h1 { flex: 1; }
  .toolbar { flex-basis: 100%; justify-content: flex-start; order: 1; }
  .toolbar:empty { display: none; }
  .panel { inset: 0; position: absolute; width: auto !important; z-index: 5; }
  .only-wide { display: none; }
  .only-narrow { display: inline-flex; }
}
</style>
