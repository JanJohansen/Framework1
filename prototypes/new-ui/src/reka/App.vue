<script setup lang="ts">
import { TooltipProvider } from "reka-ui";
import Icon from "../Icon.vue";
import { isBuilt, open, page, pages } from "../view";
import Admin from "./Admin.vue";
import Dashboard from "./Dashboard.vue";
import Explorer from "./Explorer.vue";
import Tip from "./Tip.vue";
const parts = { dashboard: Dashboard, explorer: Explorer, admin: Admin };
const boards = ["Home", "Kitchen", "Heating"];
</script>
<template>
  <TooltipProvider :delay-duration="250">
    <div class="frame">
      <nav aria-label="Views">
        <div class="logo"><b>H1</b><span>Home 1</span></div>
        <template v-for="each in pages" :key="each.key">
          <button :class="{ last: each.key === 'admin' }" :aria-current="page === each.key ? 'page' : undefined" :aria-disabled="!isBuilt(each.key)" @click="open(each.key)"><Icon :name="each.icon" /><span>{{ each.name }}</span></button>
          <div v-if="each.key === 'dashboard' && page === 'dashboard'" class="boards"><button v-for="(board, index) in boards" :key="board" :aria-current="index === 0 || undefined">{{ board }}</button></div>
        </template>
        <div class="state"><i /><span>Connected</span><Tip text="Nothing new"><button class="only-icon" aria-label="Notifications"><Icon name="bell" /></button></Tip></div>
      </nav>
      <main><component :is="parts[page]" /></main>
    </div>
  </TooltipProvider>
</template>
<style scoped>
.frame { display: grid; gap: 0.5rem; grid-template-columns: 13.5rem minmax(0, 1fr); height: 100%; padding: 0.5rem 0.5rem 0.5rem 0; }
nav { display: flex; flex-direction: column; gap: 2px; padding: 0.5rem 0 0 0.75rem; }
.logo { align-items: center; display: flex; font: 600 var(--large) / 1 var(--display); gap: 0.625rem; padding: 0 0 1.25rem 0.25rem; }
.logo b { background: var(--accent); border-radius: calc(var(--radius) * 0.8); color: var(--on-accent); font-size: var(--normal); padding: 0.5rem; }
nav button { background: none; color: var(--quiet); justify-content: start; padding-inline: 0.75rem; }
nav button:hover { background: var(--tile); color: var(--text); }
nav button[aria-current] { background: var(--tile); color: var(--text); font-weight: 600; }
nav button[aria-disabled="true"] { opacity: 0.55; }
.last { margin-top: auto; }
.boards { border-left: 1px solid var(--line); display: grid; margin: 2px 0 0.5rem 1.375rem; padding-left: 0.75rem; }
.boards button { min-height: 1.875rem; }
.boards button[aria-current] { background: none; color: var(--accent); }
.state { align-items: center; border-top: 1px solid var(--line); color: var(--quiet); display: flex; font-size: var(--small); gap: 0.5rem; margin-top: 0.5rem; padding: 0.375rem 0 0 0.75rem; }
.state i { background: var(--good); border-radius: 50%; height: 0.5rem; width: 0.5rem; }
.state button { justify-content: center; margin-left: auto; }
main { background: var(--panel); border: 1px solid var(--line); border-radius: var(--tile-radius); min-height: 0; overflow: auto; }
@media (max-width: 700px) {
  .frame { gap: 0; grid-template: minmax(0, 1fr) auto / minmax(0, 1fr); padding: 0; }
  main { border: 0; border-radius: 0; grid-row: 1; }
  nav { background: var(--bg); flex-direction: row; grid-row: 2; padding: 0.25rem; }
  nav > button { flex: 1; flex-direction: column; font-size: 0.625rem; gap: 0.125rem; min-height: 3.25rem; min-width: 0; padding: 0; justify-content: center; }
  nav > button[aria-current] { background: none; color: var(--accent); }
  .logo, .boards, .state { display: none; }
  .last { margin: 0; }
  nav > button .icon { font-size: 1.0625rem; }
}
</style>
