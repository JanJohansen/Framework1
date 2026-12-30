<script setup lang="ts">
import Icon from "../Icon.vue";
import { onCount } from "../home";
import { isBuilt, open, page, pages } from "../view";
import Admin from "./Admin.vue";
import Dashboard from "./Dashboard.vue";
import Explorer from "./Explorer.vue";
const parts = { dashboard: Dashboard, explorer: Explorer, admin: Admin };
const tabs: Record<string, string[]> = { dashboard: [], explorer: ["Objects", "Programs", "Architecture"], admin: ["Clients and plugins", "Backup", "Version"] };
const titles = { dashboard: "Living room", explorer: "Explorer", admin: "Admin" };
</script>
<template>
  <div class="frame">
    <nav aria-label="Views">
      <b class="logo">H1</b>
      <button v-for="each in pages" :key="each.key" :class="{ last: each.key === 'admin' }" :aria-current="page === each.key ? 'page' : undefined" :aria-disabled="!isBuilt(each.key)" @click="open(each.key)"><i><Icon :name="each.icon" /></i>{{ each.name }}</button>
    </nav>
    <header>
      <h1>{{ titles[page] }}</h1>
      <div v-if="tabs[page]!.length" role="tablist" class="tabs"><button v-for="(tab, index) in tabs[page]" :key="tab" role="tab" :aria-selected="index === 0">{{ tab }}</button></div>
      <span class="gap" />
      <template v-if="page === 'dashboard'"><small class="count">{{ onCount }} lamps on</small><button><Icon name="pencil" />Edit</button></template>
      <button class="only-icon" aria-label="Notifications" data-tip="Notifications"><Icon name="bell" /></button>
      <span class="dot" role="status" aria-label="Connected" />
    </header>
    <main><component :is="parts[page]" /></main>
  </div>
</template>
<style scoped>
.frame { display: grid; grid-template: 3.5rem minmax(0, 1fr) / 5.5rem minmax(0, 1fr); height: 100%; }
nav { display: flex; flex-direction: column; gap: calc(var(--step) * 2); grid-row: 1 / 3; padding: 0 0.375rem 1rem; }
.logo { display: grid; font-size: var(--large); height: 3.5rem; place-items: center; }
nav button { background: none !important; color: var(--quiet); flex-direction: column; font-size: 0.6875rem; gap: 0.1875rem; min-height: 3.25rem; padding: 0; }
nav button i { border-radius: 1rem; font-size: 0.9375rem; padding: 0.25rem 0.875rem; }
nav button:hover i { background: var(--raised); }
nav button[aria-current] { color: var(--text); font-weight: 600; }
nav button[aria-current] i { background: var(--accent); color: var(--on-accent); }
nav button[aria-disabled="true"] { opacity: 0.5; }
.last { margin-top: auto; }
header { align-items: center; display: flex; gap: calc(var(--step) * 3); padding: 0 calc(var(--step) * 5) 0 calc(var(--step) * 5); }
header h1 { font-size: 1.125rem; }
.tabs { align-self: stretch; border: 0; margin-left: calc(var(--step) * 4); }
.tabs button { height: 100%; }
.gap { flex: 1; }
.dot { background: var(--good); border-radius: 50%; height: 0.5rem; width: 0.5rem; }
main { background: var(--bg); border-radius: var(--card-radius) 0 0 0; min-height: 0; overflow: auto; }
@media (max-width: 700px) {
  .frame { grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr); }
  nav { flex-direction: row; gap: 0; grid-row: 3; padding: 0.25rem 0; }
  nav button { flex: 1; font-size: 0.625rem; min-width: 0; }
  nav button i { padding-inline: 0.625rem; }
  .logo, .count { display: none; }
  .last { margin: 0; }
  header { flex-wrap: wrap; gap: 0 0.75rem; min-height: 3.25rem; padding: 0 1rem; }
  .tabs { margin: 0; order: 9; overflow: auto; width: 100%; }
  .tabs button { white-space: nowrap; }
  main { border-radius: 0; }
}
</style>
