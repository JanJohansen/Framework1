<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "../Icon.vue";
import { onCount, outlets, plugins, turnAllOff, waiting } from "../home";
import { isBuilt, open, page, pages } from "../view";
import Admin from "./Admin.vue";
import Dashboard from "./Dashboard.vue";
import Explorer from "./Explorer.vue";
import LevelSign from "./LevelSign.vue";
const parts = { dashboard: Dashboard, explorer: Explorer, admin: Admin };
const tabs: Record<string, string[]> = { dashboard: [], explorer: ["Objects", "Programs", "Architecture"], admin: ["Clients and plugins", "Backup", "Version"] };
const titles = { dashboard: "Home", explorer: "Explorer", admin: "Admin" };
const showsNames = ref(true);
const failing = computed(() => plugins.filter(({ enabled, problem }) => enabled && problem));
/* Something fails, or somebody waits for an answer. */
const adminLevel = computed(() => (failing.value.length ? "alarm" : waiting.length ? "warning" : undefined));
/* Press the bell to see each level. */
const levels = ["warning", "alarm", undefined] as const;
const step = ref(0);
const bellLevel = computed(() => levels[step.value % levels.length]);
const power = computed(() => outlets.reduce((sum, { on, power }) => sum + (on ? power : 0), 0));
</script>
<template>
  <div class="frame" :class="{ compact: !showsNames }">
    <b class="logo">H1</b>
    <nav aria-label="Views">
      <button v-for="each in pages" :key="each.key" class="entry" :class="{ last: each.key === 'admin' }" :aria-current="page === each.key ? 'page' : undefined" :aria-disabled="!isBuilt(each.key)" :title="showsNames ? undefined : each.name" @click="open(each.key)">
        <i><Icon :name="each.icon" /></i><span class="label">{{ each.name }}</span>
        <LevelSign v-if="each.key === 'admin' && adminLevel" :level="adminLevel" class="badge" />
      </button>
      <button class="only-icon narrow" :aria-label="showsNames ? 'Hide the names' : 'Show the names'" @click="showsNames = !showsNames"><Icon name="narrow" /></button>
    </nav>
    <header>
      <h1>{{ titles[page] }}</h1>
      <div v-if="tabs[page]!.length" role="tablist" class="tabs"><button v-for="(tab, index) in tabs[page]" :key="tab" role="tab" :aria-selected="index === 0">{{ tab }}</button></div>
      <span class="gap" />
      <template v-if="page === 'dashboard'"><button :disabled="!onCount" @click="turnAllOff">Turn all off</button><button><Icon name="pencil" />Edit</button></template>
    </header>
    <main><component :is="parts[page]" /></main>
    <footer>
      <span><i class="dot" />Connected</span>
      <button v-for="each in failing" :key="each.id" class="entry failing" @click="open('admin')"><Icon name="warning" />{{ each.name }}<span class="more">{{ each.problem }}</span></button>
      <span class="more">Home Assistant: {{ power }} W</span><span class="more">{{ onCount }} lamps on</span>
      <button class="only-icon bell" :aria-label="`Notifications, ${bellLevel ?? 'none'}`" title="In the prototype, a press shows the next level" @click="step++"><Icon name="bell" /><LevelSign v-if="bellLevel" :level="bellLevel" /></button>
    </footer>
  </div>
</template>
<style scoped>
.frame { display: grid; grid-template: 3.25rem minmax(0, 1fr) 2.25rem / 5.5rem minmax(0, 1fr); height: 100%; }
.frame.compact { grid-template-columns: 3.75rem minmax(0, 1fr); }
.logo { display: grid; font-size: var(--large); place-items: center; }
nav { display: flex; flex-direction: column; gap: var(--step); grid-column: 1; grid-row: 2; overflow: auto; padding: 0 0.25rem; }
.entry { background: none; }
nav .entry { color: var(--quiet); flex-direction: column; font-size: var(--small); gap: 0.125rem; min-height: 3.25rem; padding: 0.25rem 0; position: relative; }
nav .entry:hover { background: none; color: var(--text); }
nav i { border-radius: 1rem; display: grid; font-size: 1.125rem; padding: 0.2rem 0.9rem; }
[aria-current] i { background: color-mix(in srgb, var(--accent) 26%, transparent); }
nav .entry[aria-current] { color: var(--accent); font-weight: 600; }
[aria-disabled="true"] { cursor: default; opacity: 0.6; }
.last { margin-top: auto; }
.narrow { align-self: center; }
.compact .narrow { rotate: 180deg; }
.compact .label { clip-path: inset(50%); height: 1px; overflow: hidden; position: absolute; width: 1px; }
.badge { left: calc(50% + 0.6rem); position: absolute; top: 0; }
header { align-items: center; display: flex; gap: calc(var(--step) * 2); grid-column: 2; grid-row: 1; padding: 0 calc(var(--step) * 5); }
h1 { font-size: 1.125rem; }
.tabs { align-self: stretch; border: 0; margin-left: calc(var(--step) * 5); }
.gap { flex: 1; }
main { background: var(--bg); border-radius: var(--card-radius) 0 0 var(--card-radius); grid-column: 2; grid-row: 2; overflow: auto; }
footer { align-items: center; color: var(--quiet); display: flex; font-size: var(--small); gap: calc(var(--step) * 5); grid-column: 1 / 3; grid-row: 3; padding: 0 calc(var(--step) * 3); }
footer > span { align-items: center; display: flex; gap: 0.5rem; white-space: nowrap; }
footer button { min-height: 1.75rem; }
.dot { background: var(--good); border-radius: 50%; height: 0.5rem; width: 0.5rem; }
footer .failing { background: color-mix(in oklab, var(--bad) 24%, var(--frame)); color: var(--bad); font-weight: 600; min-width: 0; }
footer .failing .icon { font-size: 1.125rem; }
.bell { font-size: 1.25rem; margin: 0 0.5rem 0 auto; position: relative; }
.bell .level { left: 50%; position: absolute; top: -0.125rem; }
@media (max-width: 700px) {
  .frame, .frame.compact { grid-template: auto minmax(0, 1fr) auto auto / minmax(0, 1fr); }
  .logo, .narrow, .more { display: none; }
  header { flex-wrap: wrap; grid-column: 1; min-height: 3.25rem; padding: 0.25rem 1rem; }
  .tabs { margin: 0; order: 9; overflow: auto; width: 100%; }
  .tabs button { white-space: nowrap; }
  main { border-radius: 0; grid-column: 1; }
  footer { grid-column: 1; grid-row: 3; }
  nav { flex-direction: row; grid-row: 4; padding-bottom: 0.25rem; }
  nav .entry { flex: 1; font-size: 0.65rem; min-width: 0; }
  nav i { padding-inline: 0.7rem; }
  .last { margin: 0; }
}
</style>
