<script setup lang="ts">
import { AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogOverlay, AlertDialogPortal, AlertDialogRoot, AlertDialogTitle, DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from "reka-ui";
import { ref } from "vue";
import Icon from "../Icon.vue";
import { approve, clients, plugins, removeClient, waiting } from "../home";
import Toggle from "./Toggle.vue";
const chosen = ref<{ id: string; name: string }>();
const isAsking = ref(false);
function ask(client: { id: string; name: string }) { chosen.value = client; isAsking.value = true; }
</script>
<template>
  <div class="admin">
    <header><h1>Admin</h1><p class="quiet">Who may use Home 1, and what it consists of</p></header>
    <section v-for="each in waiting" :key="each.id" class="wait"><span class="sign"><Icon name="device" /></span><div class="name"><h2>{{ each.name }} wants in</h2><p class="quiet">From {{ each.from }}. Check that it shows this code:</p></div><b class="code">{{ each.code }}</b><div class="buttons"><button>Refuse</button><button class="main" @click="approve(each.id)">Approve</button></div></section>
    <section>
      <h2>Clients</h2>
      <div class="list">
        <div v-for="client in clients" :key="client.id" class="row">
          <span class="sign"><Icon name="device" /></span>
          <div class="name"><h3>{{ client.name }}</h3><small>{{ client.isOwn ? "This browser" : client.about }} · {{ client.seen }}</small></div>
          <label><small>Administrator</small><Toggle v-model="client.administrator" :label="`${client.name} is an administrator`" :disabled="client.isOwn" /></label>
          <label><small>Enabled</small><Toggle v-model="client.enabled" :label="`${client.name} is enabled`" :disabled="client.isOwn" /></label>
          <DropdownMenuRoot><DropdownMenuTrigger class="only-icon" :aria-label="`More about ${client.name}`"><Icon name="more" /></DropdownMenuTrigger><DropdownMenuPortal><DropdownMenuContent class="above" align="end" :side-offset="4"><DropdownMenuItem><Icon name="pencil" />Rename</DropdownMenuItem><DropdownMenuItem v-if="!client.isOwn" class="danger" @select="ask(client)"><Icon name="trash" />Remove …</DropdownMenuItem></DropdownMenuContent></DropdownMenuPortal></DropdownMenuRoot>
        </div>
      </div>
    </section>
    <section>
      <h2>Plugins</h2>
      <div class="plugins">
        <article v-for="plugin in plugins" :key="plugin.id" :class="{ failed: plugin.problem }"><div class="top"><span class="sign"><Icon :name="plugin.icon" /></span><Toggle v-model="plugin.enabled" :label="`${plugin.name} is enabled`" /></div><h3>{{ plugin.name }}</h3><small v-if="plugin.problem" class="problem"><Icon name="warning" />{{ plugin.problem }}</small><small v-else>{{ plugin.about }}</small></article>
      </div>
    </section>
    <AlertDialogRoot v-model:open="isAsking"><AlertDialogPortal><AlertDialogOverlay class="shade" /><AlertDialogContent class="dialog"><AlertDialogTitle as="h2">Remove {{ chosen?.name }}?</AlertDialogTitle><AlertDialogDescription>It is disconnected at once, and must ask to be approved again.</AlertDialogDescription><div><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction class="danger" @click="removeClient(chosen!.id)">Remove</AlertDialogAction></div></AlertDialogContent></AlertDialogPortal></AlertDialogRoot>
  </div>
</template>
<style scoped>
.admin { display: grid; gap: calc(var(--step) * 7); margin: 0 auto; max-width: 64rem; padding: calc(var(--step) * 7); }
section > h2 { margin-bottom: calc(var(--step) * 3); }
.sign { background: var(--over); border-radius: var(--radius); display: grid; flex: none; height: 2.5rem; place-items: center; width: 2.5rem; }
.wait { align-items: center; background: color-mix(in srgb, var(--accent) 14%, var(--tile)); border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent); border-radius: var(--tile-radius); display: flex; flex-wrap: wrap; gap: calc(var(--step) * 4); padding: calc(var(--step) * 4) calc(var(--step) * 5); }
.name { flex: 1; min-width: 0; }
.name small { display: block; }
.code { font: 600 1.375rem Consolas, monospace; letter-spacing: 0.06em; }
.buttons { display: flex; gap: calc(var(--step) * 2); }
.list { background: var(--tile); border-radius: var(--tile-radius); }
.row { align-items: center; display: flex; gap: calc(var(--step) * 4); padding: calc(var(--step) * 3) calc(var(--step) * 4); }
.row + .row { border-top: 1px solid var(--line); }
label { align-items: center; display: flex; gap: 0.5rem; }
.plugins { display: grid; gap: calc(var(--step) * 3); grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); }
article { background: var(--tile); border-radius: var(--tile-radius); padding: calc(var(--step) * 4); }
article small { display: flex; gap: 0.25rem; }
.top { align-items: center; display: flex; justify-content: space-between; margin-bottom: calc(var(--step) * 3); }
.failed { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--bad) 50%, transparent); }
.problem { color: var(--bad); }
@media (max-width: 700px) {
  .admin { gap: 1.5rem; padding: 1.25rem 1rem; }
  .row { flex-wrap: wrap; gap: 0.5rem 0.75rem; }
  .row .name { flex-basis: 60%; }
  .row > button { order: 1; }
  .row > label { order: 2; flex: 1; }
  .wait .name { flex-basis: 70%; }
  .buttons, .buttons button { flex: 1; }
}
</style>
