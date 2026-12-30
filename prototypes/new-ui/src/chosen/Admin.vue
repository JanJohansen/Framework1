<script setup lang="ts">
import { ref, useTemplateRef } from "vue";
import Icon from "../Icon.vue";
import { approve, clients, plugins, removeClient, waiting } from "../home";
const dialog = useTemplateRef("dialog");
const chosen = ref<{ id: string; name: string }>();
function ask(client: { id: string; name: string }) { chosen.value = client; dialog.value!.showModal(); }
</script>
<template>
  <div class="admin">
    <section v-if="waiting.length" class="card waiting" role="status">
      <div v-for="each in waiting" :key="each.id" class="row"><span class="sign"><Icon name="device" /></span><div class="name"><h2>{{ each.name }} wants to be approved</h2><p>From {{ each.from }}. Check that it shows this code:</p></div><b class="code">{{ each.code }}</b><button>Refuse</button><button class="main" @click="approve(each.id)">Approve</button></div>
    </section>
    <section class="card">
      <h2>Clients</h2>
      <div class="row head"><small class="name" /><small class="cell">Administrator</small><small class="cell">Enabled</small><span class="end" /></div>
      <div v-for="client in clients" :key="client.id" class="row">
        <div class="name"><h3>{{ client.name }} <span v-if="client.isOwn" class="badge">This browser</span></h3><small>{{ client.about }} · {{ client.seen }}</small></div>
        <span class="cell"><input v-model="client.administrator" type="checkbox" role="switch" :disabled="client.isOwn" :aria-label="`${client.name} is an administrator`" /></span>
        <span class="cell"><input v-model="client.enabled" type="checkbox" role="switch" :disabled="client.isOwn" :aria-label="`${client.name} is enabled`" /></span>
        <span class="end"><button class="only-icon" data-tip="Rename" :aria-label="`Rename ${client.name}`"><Icon name="pencil" /></button><button v-if="!client.isOwn" class="only-icon removes" data-tip="Remove" :aria-label="`Remove ${client.name}`" @click="ask(client)"><Icon name="trash" /></button></span>
      </div>
    </section>
    <section class="card">
      <h2>Plugins</h2>
      <div v-for="plugin in plugins" :key="plugin.id" class="row" :class="{ failing: plugin.problem && plugin.enabled }">
        <span class="sign"><Icon :name="plugin.problem && plugin.enabled ? 'warning' : plugin.icon" /></span>
        <div class="name"><h3>{{ plugin.name }}</h3><p v-if="plugin.problem && plugin.enabled" class="problem">{{ plugin.problem }}</p><small v-else>{{ plugin.about }}</small></div>
        <span class="cell"><input v-model="plugin.enabled" type="checkbox" role="switch" :aria-label="`${plugin.name} is enabled`" /></span>
        <span class="end"><button class="only-icon" data-tip="Configure" :aria-label="`Configure ${plugin.name}`"><Icon name="configure" /></button><button class="only-icon" data-tip="Open in the Explorer" :aria-label="`Open ${plugin.name} in the Explorer`"><Icon name="search" /></button></span>
      </div>
    </section>
    <dialog ref="dialog" aria-labelledby="question"><h2 id="question">Remove {{ chosen?.name }}?</h2><p>It is disconnected at once, and must ask to be approved again.</p><form method="dialog"><button>Cancel</button><button class="danger" @click="removeClient(chosen!.id)">Remove</button></form></dialog>
  </div>
</template>
<style scoped>
.admin { display: grid; gap: calc(var(--step) * 4); margin: 0 auto; max-width: 56rem; padding: calc(var(--step) * 5); }
.card { padding: calc(var(--step) * 2) 0; }
.card > h2 { padding: calc(var(--step) * 2) calc(var(--step) * 4); }
.waiting { background: color-mix(in oklab, var(--accent) 26%, var(--card)); border: 2px solid var(--accent); }
.waiting .sign { background: var(--accent); color: var(--on-accent); font-size: 1.5rem; height: 3rem; width: 3rem; }
.waiting .code { font: 700 1.5rem/1 Consolas, monospace; letter-spacing: 0.06em; margin-right: calc(var(--step) * 2); }
.waiting button:not(.main) { background: var(--bg); }
.failing { background: color-mix(in oklab, var(--bad) 17%, var(--card)); box-shadow: inset 4px 0 var(--bad); }
.failing .sign { background: none; color: var(--bad); font-size: 2rem; place-content: center; }
.removes:hover { color: var(--bad); }
.row { align-items: center; display: flex; gap: calc(var(--step) * 3); min-height: 3.5rem; padding: calc(var(--step) * 1.5) calc(var(--step) * 4); }
.row + .row:not(.head + .row) { border-top: 1px solid var(--line); }
.head { min-height: 0; }
.name { flex: 1; min-width: 0; }
.name small { display: block; }
.cell { text-align: center; width: 5.5rem; }
.end { display: flex; justify-content: end; width: calc(var(--control) * 2); }
.sign { background: var(--raised); border-radius: var(--radius); display: grid; height: 2.25rem; place-items: center; width: 2.25rem; }
.badge { background: var(--raised); border-radius: 1rem; color: var(--quiet); font-size: var(--small); font-weight: 400; padding: 0.0625rem 0.5rem; }
.problem { color: var(--bad); font-weight: 600; }
@media (max-width: 700px) { .admin { padding: 1rem; } .cell { width: 3.5rem; } .head .cell { font-size: 0.65rem; } .end { flex-direction: column; width: var(--control); } .row { gap: 0.5rem; } .waiting .row { flex-wrap: wrap; } .waiting .name { flex-basis: 70%; } .waiting .code { flex-basis: 100%; text-align: center; } .waiting button { flex: 1; } }
</style>
