<script setup lang="ts">
import { ref } from "vue";
import Icon from "../Icon.vue";
import { approve, clients, plugins, removeClient, waiting } from "../home";
const chosen = ref<{ id: string; name: string }>();
const isAsking = ref(false);
function ask(client: { id: string; name: string }) { chosen.value = client; isAsking.value = true; }
function remove() { removeClient(chosen.value!.id); isAsking.value = false; }
</script>
<template>
  <div class="admin">
    <v-card v-for="each in waiting" :key="each.id" color="primary" variant="tonal" :title="`${each.name} wants to be approved`" :subtitle="`It shows the code ${each.code}, from ${each.from}`"><template #prepend><Icon name="device" /></template><v-card-actions><v-spacer /><v-btn>Refuse</v-btn><v-btn variant="flat" color="primary" @click="approve(each.id)">Approve</v-btn></v-card-actions></v-card>
    <v-card flat border title="Clients">
      <v-table>
        <thead><tr><th>Name</th><th>Administrator</th><th>Enabled</th><th /></tr></thead>
        <tbody>
          <tr v-for="client in clients" :key="client.id">
            <td class="py-2">{{ client.name }} <v-chip v-if="client.isOwn" size="x-small">This browser</v-chip><div class="text-body-small text-medium-emphasis">{{ client.about }} · {{ client.seen }}</div></td>
            <td><v-switch v-model="client.administrator" :disabled="client.isOwn" :aria-label="`${client.name} is an administrator`" /></td>
            <td><v-switch v-model="client.enabled" :disabled="client.isOwn" :aria-label="`${client.name} is enabled`" /></td>
            <td><v-menu location="bottom end"><template #activator="{ props }"><v-btn v-bind="props" icon variant="text" size="small" :aria-label="`More about ${client.name}`"><Icon name="more" /></v-btn></template><v-list density="compact"><v-list-item title="Rename" @click="() => {}" /><v-list-item v-if="!client.isOwn" title="Remove …" base-color="error" @click="ask(client)" /></v-list></v-menu></td>
          </tr>
        </tbody>
      </v-table>
    </v-card>
    <v-card flat border title="Plugins">
      <v-list lines="two"><v-list-item v-for="plugin in plugins" :key="plugin.id" :title="plugin.name"><template #prepend><v-avatar variant="tonal"><Icon :name="plugin.icon" /></v-avatar></template><v-list-item-subtitle :class="{ 'text-error': plugin.problem }">{{ plugin.problem || plugin.about }}</v-list-item-subtitle><template #append><v-switch v-model="plugin.enabled" :aria-label="`${plugin.name} is enabled`" /></template></v-list-item></v-list>
    </v-card>
    <v-dialog v-model="isAsking" max-width="420"><v-card :title="`Remove ${chosen?.name}?`" text="It is disconnected at once, and must ask to be approved again."><v-card-actions><v-spacer /><v-btn @click="isAsking = false">Cancel</v-btn><v-btn color="error" variant="tonal" @click="remove">Remove</v-btn></v-card-actions></v-card></v-dialog>
  </div>
</template>
<style scoped>
.admin { display: grid; gap: 16px; margin: 0 auto; max-width: 900px; padding: 20px; }
@media (max-width: 700px) { .admin { padding: 12px; } .admin :deep(:is(td, th)) { padding: 0 8px !important; } }
</style>
