<script setup lang="ts">
// PROTOTYPE. The frame: navigation column, the view that is open, and the footer.
import { computed, defineComponent, h, provide, ref, watchEffect } from "vue";
import { useHome, type Plugin } from "../sdk/index.ts";
import NavigationEntry from "./NavigationEntry.vue";
import PrototypeBar from "./PrototypeBar.vue";
import StatusEntry from "./StatusEntry.vue";
import { isNarrow } from "./panels.ts";
import ToolEntry from "./ToolEntry.vue";
import ViewDocked from "./ViewDocked.vue";
import ViewFlat from "./ViewFlat.vue";
import ViewTopBar from "./ViewTopBar.vue";

const { plugins } = defineProps<{ plugins: Record<string, Plugin> }>();
const variant = ref(new URLSearchParams(location.search).get("variant") ?.toUpperCase() ?? "D");
const View = defineComponent({ inheritAttrs: false, setup: (_, { slots, attrs }) => () => chosenView(attrs, slots) });
const chosenView = (attrs: any, slots: any) => h({ A: ViewDocked, B: ViewTopBar }[variant.value] ?? ViewFlat, attrs, slots);
provide("f1:template:f1.view@1", View);
provide("f1:template:f1.navigation@1", NavigationEntry);
provide("f1:template:f1.status@1", StatusEntry);
provide("f1:template:f1.tool@1", ToolEntry);
const home = useHome();
/** Nothing of a disabled plugin is on the page. */
const enabled = computed(() => Object.fromEntries(Object.entries(plugins).filter(([name]) => !home.plugins[name])));

const withView = computed(() => Object.keys(enabled.value).filter((name) => plugins[name]!.view));
const address = ref(location.hash);
addEventListener("hashchange", () => (address.value = location.hash));
const parts = computed(() => /^#\/([^/]+)(?:\/(.+))?$/.exec(address.value));
const current = computed(() => withView.value.find((name) => name === parts.value?.[1]) ?? withView.value.find((name) => name === "lamps") ?? withView.value[0]!);
const path = computed(() => (parts.value?.[1] === current.value ? parts.value[2] : undefined));
const entries = (atBottom: boolean) => withView.value.filter((name) => !!plugins[name]!.atBottom === atBottom);
const isConnected = ref(true);
/** In version C, the user can hide the names to get a narrower column. */
const showsNames = ref(true);
const labelled = computed(() => variant.value === "B" || ("CD".includes(variant.value) && (showsNames.value || isNarrow.value)));
watchEffect(() => (document.title = `PROTOTYPE: ${current.value}`));
</script>

<template>
  <div class="frame" :class="[variant === 'A' ? 'A' : 'B', { C: variant === 'C', D: variant === 'D', compact: 'CD'.includes(variant) && !labelled }]">
    <div v-if="variant !== 'A'" class="bar">
      <strong class="brand">F1</strong>
      <div id="top-bar" />
      <!-- Always here, whichever view is open. -->
      <div class="tools"><template v-for="(plugin, name) in enabled" :key="name"><component :is="plugin.tool" v-if="plugin.tool" :plugin="name" /></template></div>
    </div>
    <nav aria-label="Plugins">
      <component :is="plugins[name]!.navigation" v-for="name in entries(false)" :key="name" :plugin="name" :current="name === current" :labelled="labelled" />
      <span class="space" />
      <component :is="plugins[name]!.navigation" v-for="name in entries(true)" :key="name" :plugin="name" :current="name === current" :labelled="labelled" />
      <button v-if="'CD'.includes(variant)" class="quiet names" :aria-pressed="showsNames" :aria-label="showsNames ? 'Hide the names' : 'Show the names'" :title="showsNames ? 'Hide the names' : 'Show the names'" @click="showsNames = !showsNames">{{ showsNames ? "«" : "»" }}</button>
    </nav>
    <div class="place"><component :is="plugins[current]!.view" :key="current" :plugin="current" :path="path" /></div>
    <footer>
      <button class="quiet connection" :class="{ lost: !isConnected }" title="Click to try a lost connection" @click="isConnected = !isConnected">{{ isConnected ? "Connected" : "No connection. Trying again …" }}</button>
      <template v-for="(plugin, name) in enabled" :key="name"><component :is="plugin.status" v-if="plugin.status" :plugin="name" /></template>
      <span class="space" />
      <span id="view-footer" />
    </footer>
    <PrototypeBar v-model="variant" />
  </div>
</template>

<style scoped>
.frame { display: grid; grid-template: "nav place" minmax(0, 1fr) "footer footer" auto / 3rem minmax(0, 1fr); height: 100dvh; }
.frame.B { grid-template: "top top" 3rem "nav place" minmax(0, 1fr) "footer footer" auto / 5.25rem minmax(0, 1fr); }
nav { background: var(--f1-raised); border-right: 1px solid var(--f1-border); display: flex; flex-direction: column; grid-area: nav; }
.B nav { background: none; border: none; gap: 0.35rem; padding: 0 0.35rem 0.5rem; }
.bar { align-items: center; display: flex; gap: var(--f1-space); grid-area: top; padding-right: 0.6rem; }
#top-bar { align-items: center; display: flex; flex: 1; gap: var(--f1-space); min-width: 0; }
.tools { display: flex; }
.brand { text-align: center; width: 5rem; }
.place { grid-area: place; min-width: 0; position: relative; }
footer { align-items: center; background: var(--f1-raised); border-top: 1px solid var(--f1-border); color: var(--f1-quiet); display: flex; font-size: 0.75rem; gap: 1.25rem; grid-area: footer; height: 1.6rem; overflow: hidden; padding: 0 0.75rem 0 0.25rem; white-space: nowrap; }
.B footer { background: none; }
.frame.compact { grid-template-columns: 3.25rem minmax(0, 1fr); }
.C .bar, .C nav, .C footer { background: var(--f1-raised); }
.C .bar { border-bottom: 1px solid var(--f1-border); }
.C nav { border-right: 1px solid var(--f1-border); padding-top: 0.35rem; }
.compact nav { padding-inline: 0; }
.compact .brand { width: 3rem; }
/* Version D: bar, navigation and footer are one frame without lines, and the view lies in it. In the dark setting,
   the panels and the content have the same, darkest colour, and only a thin line of the frame between them. */
.D {
  --f1-background: light-dark(#d9dde4, #0f1115);
  --f1-surface: light-dark(#e8ebf0, #0f1115);
  /* What lies on top of the view must stand out from it. */
  --f1-window: light-dark(#e8ebf0, #1a1d23);
  --f1-raised: light-dark(#cdd2db, #2e333d);
  --f1-border: light-dark(#b9c0cb, #3a404b);
  --f1-quiet: light-dark(#3f4654, #9ba3b2);
  --f1-accent: light-dark(#1747a8, #7aa5ff);
  --f1-selected: light-dark(#c3d2f3, #2b3a59);
  --f1-panel-line: none;
  background: light-dark(#bfc5d0, #1a1d23);
}
.D .bar, .D nav, .D footer { background: none; border: none; }
.D nav { padding-top: 0.35rem; }
.D .place { border-radius: 0.9rem 0 0 0.9rem; overflow: hidden; }
.D nav :deep(a.current:not(.labelled)) { box-shadow: none; }
.D nav :deep(a.current:not(.labelled) .icon) { background: var(--f1-selected); border-radius: 1rem; padding: 0.25rem 0.6rem; }
.names { color: var(--f1-quiet); padding: 0; }
.connection { color: inherit; min-height: 0; padding: 0 0.5rem; }
.connection::before { background: var(--f1-good); border-radius: 50%; content: ""; display: inline-block; height: 0.5rem; margin-right: 0.4rem; width: 0.5rem; }
.connection.lost { color: var(--f1-bad); }
.connection.lost::before { background: var(--f1-bad); }
.space { flex: 1; }
@media (max-width: 700px) {
  .frame { grid-template: "place" minmax(0, 1fr) "footer" auto "nav" auto / minmax(0, 1fr); }
  .frame.B { grid-template: "top" auto "place" minmax(0, 1fr) "footer" auto "nav" auto / minmax(0, 1fr); }
  nav, .B nav { border-right: none; border-top: 1px solid var(--f1-border); flex-direction: row; padding: 0; }
  nav .space, .names { display: none; }
  .frame.compact { grid-template-columns: minmax(0, 1fr); }
  .C nav { border-right: none; padding-top: 0; }
  .brand { width: 2.5rem; }
  .bar { flex-wrap: wrap; padding: 0.4rem 0.6rem; }
  .brand { line-height: 1.9rem; }
  /* The toolbar of the view gets a line of its own, below the icons too. */
  #top-bar { display: contents; }
  .D .place { border-radius: 0.9rem; }
  .D nav { padding-top: 0; }
}
</style>
