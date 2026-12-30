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
    <section v-if="waiting.length" class="card waiting">
      <div v-for="each in waiting" :key="each.id" class="row"><Icon name="device" /><div class="name"><h3>{{ each.name }} wants to be approved</h3><small>It shows the code <b>{{ each.code }}</b>, from {{ each.from }}</small></div><button>Refuse</button><button class="main" @click="approve(each.id)">Approve</button></div>
    </section>
    <section class="card">
      <h2>Clients</h2>
      <div class="row head"><small class="name" /><small class="cell">Administrator</small><small class="cell">Enabled</small><span class="end" /></div>
      <div v-for="client in clients" :key="client.id" class="row">
        <div class="name"><h3>{{ client.name }} <span v-if="client.isOwn" class="badge">This browser</span></h3><small>{{ client.about }} · {{ client.seen }}</small></div>
        <span class="cell"><input v-model="client.administrator" type="checkbox" role="switch" :disabled="client.isOwn" :aria-label="`${client.name} is an administrator`" /></span>
        <span class="cell"><input v-model="client.enabled" type="checkbox" role="switch" :disabled="client.isOwn" :aria-label="`${client.name} is enabled`" /></span>
        <span class="end"><button class="only-icon" :popovertarget="`menu-${client.id}`" :aria-label="`More about ${client.name}`"><Icon name="more" /></button>
          <span :id="`menu-${client.id}`" popover class="menu"><button :popovertarget="`menu-${client.id}`"><Icon name="pencil" />Rename</button><button v-if="!client.isOwn" class="danger" :popovertarget="`menu-${client.id}`" @click="ask(client)"><Icon name="trash" />Remove …</button></span></span>
      </div>
    </section>
    <section class="card">
      <h2>Plugins</h2>
      <div v-for="plugin in plugins" :key="plugin.id" class="row">
        <span class="sign"><Icon :name="plugin.icon" /></span>
        <div class="name"><h3>{{ plugin.name }}</h3><small v-if="plugin.problem" class="problem">{{ plugin.problem }}</small><small v-else>{{ plugin.about }}</small></div>
        <span class="cell"><input v-model="plugin.enabled" type="checkbox" role="switch" :aria-label="`${plugin.name} is enabled`" /></span>
        <span class="end"><button class="only-icon" :aria-label="`More about ${plugin.name}`"><Icon name="more" /></button></span>
      </div>
    </section>
    <dialog ref="dialog" aria-labelledby="question"><h2 id="question">Remove {{ chosen?.name }}?</h2><p>It is disconnected at once, and must ask to be approved again.</p><form method="dialog"><button>Cancel</button><button class="danger" @click="removeClient(chosen!.id)">Remove</button></form></dialog>
  </div>
</template>
<style scoped>
.admin { display: grid; gap: calc(var(--step) * 4); margin: 0 auto; max-width: 56rem; padding: calc(var(--step) * 5); }
.card { padding: calc(var(--step) * 2) 0; }
.card > h2 { padding: calc(var(--step) * 2) calc(var(--step) * 4); }
.waiting { border-color: var(--accent); }
.row { align-items: center; display: flex; gap: calc(var(--step) * 3); min-height: 3.5rem; padding: calc(var(--step) * 1.5) calc(var(--step) * 4); }
.row + .row:not(.head + .row) { border-top: 1px solid var(--line); }
.head { min-height: 0; }
.name { flex: 1; min-width: 0; }
.name small { display: block; }
.cell { text-align: center; width: 5.5rem; }
.end { width: var(--control); }
.sign { background: var(--raised); border-radius: var(--radius); display: grid; height: 2.25rem; place-items: center; width: 2.25rem; }
.badge { background: var(--raised); border-radius: 1rem; color: var(--quiet); font-size: var(--small); font-weight: 400; padding: 0.0625rem 0.5rem; }
.problem { color: var(--bad); }
.menu .danger { background: none; }
@media (max-width: 700px) { .admin { padding: 1rem; } .cell { width: 4.25rem; } .row { gap: 0.5rem; } .waiting .row { flex-wrap: wrap; } .waiting .name { flex-basis: 75%; } .waiting button { flex: 1; } }
</style>
