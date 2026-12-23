<script setup lang="ts">
// Version A. Panels have the full height and touch each other. The title is only above the content.
import PanelButton from "./PanelButton.vue";
import Splitter from "./Splitter.vue";
import { usePanels, viewEvents, viewProps } from "./panels.ts";
const props = defineProps(viewProps);
const emit = defineEmits(viewEvents);
const { panels, leftOpen, rightOpen } = usePanels(props, emit);
</script>

<template>
  <div class="view">
    <aside v-if="$slots.left && leftOpen" class="panel left" :style="{ width: `${panels.left.size}px` }">
      <header>{{ leftTitle }}<PanelButton v-model="leftOpen" class="only-narrow" side="left" /></header>
      <div class="scroll" :data-plugin="plugin"><slot name="left" /></div>
    </aside>
    <Splitter v-if="$slots.left && leftOpen" v-model="panels.left.size" class="only-wide" side="left" :usual="230" @collapse="leftOpen = false" />
    <main>
      <header>
        <PanelButton v-if="$slots.left" v-model="leftOpen" side="left" />
        <h1>{{ title }}</h1>
        <div class="toolbar" :data-plugin="plugin"><slot name="toolbar" /></div>
        <PanelButton v-if="$slots.right" v-model="rightOpen" side="right" />
      </header>
      <div class="scroll" :class="{ edge: edgeToEdge }" :data-plugin="plugin"><slot /></div>
    </main>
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
.panel { background: var(--f1-background); display: flex; flex: none; flex-direction: column; min-width: 0; }
.left { border-right: 1px solid var(--f1-border); }
.right { border-left: 1px solid var(--f1-border); }
header { align-items: center; box-sizing: border-box; display: flex; flex: none; gap: var(--f1-space); height: 2.75rem; padding: 0 0.75rem; }
main > header { border-bottom: 1px solid var(--f1-border); }
.panel > header { color: var(--f1-quiet); font-size: 0.8rem; font-weight: 600; justify-content: space-between; }
h1 { font-size: 0.95rem; font-weight: 600; margin: 0; white-space: nowrap; }
.toolbar { display: flex; flex: 1; gap: var(--f1-space); justify-content: flex-end; min-width: 0; }
.scroll { flex: 1; overflow: auto; padding: 0.75rem; }
.edge { padding: 0; }
.only-narrow { display: none; }
@media (max-width: 700px) {
  main > header { flex-wrap: wrap; height: auto; min-height: 2.75rem; padding-block: 0.4rem; }
  h1 { flex: 1; }
  .toolbar { flex-basis: 100%; justify-content: flex-start; order: 1; }
  .toolbar:empty { display: none; }
  .panel { inset: 0; position: absolute; width: auto !important; z-index: 5; }
  .only-wide { display: none; }
  .only-narrow { display: inline-flex; }
}
</style>
