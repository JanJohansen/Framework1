<script setup lang="ts">
// PROTOTYPE. The frame: navigation column, the view that is open, and the footer.
import { computed, defineComponent, h, provide, ref, watchEffect } from "vue";
import type { Plugin } from "../sdk/index.ts";
import NavigationEntry from "./NavigationEntry.vue";
import PrototypeBar from "./PrototypeBar.vue";
import StatusEntry from "./StatusEntry.vue";
import ViewDocked from "./ViewDocked.vue";
import ViewTopBar from "./ViewTopBar.vue";

const { plugins } = defineProps<{ plugins: Record<string, Plugin> }>();
const variant = ref(new URLSearchParams(location.search).get("variant") === "B" ? "B" : "A");
const View = defineComponent({ inheritAttrs: false, setup: (_, { slots, attrs }) => () => chosenView(attrs, slots) });
const chosenView = (attrs: any, slots: any) => h(variant.value === "A" ? ViewDocked : ViewTopBar, attrs, slots);
provide("f1:template:f1.view@1", View);
provide("f1:template:f1.navigation@1", NavigationEntry);
provide("f1:template:f1.status@1", StatusEntry);

const withView = computed(() => Object.keys(plugins).filter((name) => plugins[name]!.view));
const address = ref(location.hash);
addEventListener("hashchange", () => (address.value = location.hash));
const current = computed(() => withView.value.find((name) => address.value === `#/${name}`) ?? "lamps");
const entries = (atBottom: boolean) => withView.value.filter((name) => !!plugins[name]!.atBottom === atBottom);
const isConnected = ref(true);
watchEffect(() => (document.title = `PROTOTYPE: ${current.value}`));
</script>

<template>
  <div class="frame" :class="variant">
    <div v-if="variant === 'B'" id="top-bar"><strong class="brand">F1</strong></div>
    <nav aria-label="Plugins">
      <component :is="plugins[name]!.navigation" v-for="name in entries(false)" :key="name" :plugin="name" :current="name === current" :labelled="variant === 'B'" />
      <span class="space" />
      <component :is="plugins[name]!.navigation" v-for="name in entries(true)" :key="name" :plugin="name" :current="name === current" :labelled="variant === 'B'" />
    </nav>
    <div class="place"><component :is="plugins[current]!.view" :key="current" :plugin="current" /></div>
    <footer>
      <button class="quiet connection" :class="{ lost: !isConnected }" title="Click to try a lost connection" @click="isConnected = !isConnected">{{ isConnected ? "Connected" : "No connection. Trying again …" }}</button>
      <template v-for="(plugin, name) in plugins" :key="name"><component :is="plugin.status" v-if="plugin.status" :plugin="name" /></template>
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
#top-bar { align-items: center; display: flex; gap: var(--f1-space); grid-area: top; padding: 0 0.9rem 0 0; }
.brand { text-align: center; width: 5rem; }
.place { grid-area: place; min-width: 0; position: relative; }
footer { align-items: center; background: var(--f1-raised); border-top: 1px solid var(--f1-border); color: var(--f1-quiet); display: flex; font-size: 0.75rem; gap: 1.25rem; grid-area: footer; height: 1.6rem; overflow: hidden; padding: 0 0.75rem 0 0.25rem; white-space: nowrap; }
.B footer { background: none; }
.connection { color: inherit; min-height: 0; padding: 0 0.5rem; }
.connection::before { background: var(--f1-good); border-radius: 50%; content: ""; display: inline-block; height: 0.5rem; margin-right: 0.4rem; width: 0.5rem; }
.connection.lost { color: var(--f1-bad); }
.connection.lost::before { background: var(--f1-bad); }
.space { flex: 1; }
@media (max-width: 700px) {
  .frame { grid-template: "place" minmax(0, 1fr) "footer" auto "nav" auto / minmax(0, 1fr); }
  .frame.B { grid-template: "top" auto "place" minmax(0, 1fr) "footer" auto "nav" auto / minmax(0, 1fr); }
  nav, .B nav { border-right: none; border-top: 1px solid var(--f1-border); flex-direction: row; padding: 0; }
  nav .space { display: none; }
  .brand { width: 2.5rem; }
  #top-bar { flex-wrap: wrap; padding: 0.4rem 0.75rem; }
}
</style>
