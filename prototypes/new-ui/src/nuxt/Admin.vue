<script setup lang="ts">
import { ref } from "vue";
import { approve, clients, plugins, removeClient, waiting } from "../home";
type Client = (typeof clients)[number];
const chosen = ref<Client>();
const isAsking = ref(false);
const itemsFor = (client: Client) => [[{ label: "Rename", icon: "i-f1-pencil" }], ...(client.isOwn ? [] : [[{ label: "Remove …", icon: "i-f1-trash", color: "error" as const, onSelect: () => { chosen.value = client; isAsking.value = true; } }]])];
const columns = [{ accessorKey: "name", header: "Name" }, { accessorKey: "administrator", header: "Administrator" }, { accessorKey: "enabled", header: "Enabled" }, { id: "more" }];
function remove() { removeClient(chosen.value!.id); isAsking.value = false; }
</script>
<template>
  <UDashboardPanel id="admin">
    <template #header><UDashboardNavbar title="Admin" /></template>
    <template #body>
      <div class="mx-auto grid w-full max-w-4xl gap-6">
        <UAlert v-for="each in waiting" :key="each.id" color="primary" variant="subtle" icon="i-f1-device" :title="`${each.name} wants to be approved`" :description="`It shows the code ${each.code}, from ${each.from}`" :actions="[{ label: 'Approve', onClick: () => approve(each.id) }, { label: 'Refuse', color: 'neutral', variant: 'subtle' }]" />
        <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0', header: 'py-3 sm:py-3' }">
          <template #header><p class="font-semibold text-highlighted">Clients</p></template>
          <UTable :data="[...clients]" :columns="columns" :ui="{ td: 'whitespace-normal py-3' }">
            <template #name-cell="{ row }"><p class="font-medium text-highlighted">{{ row.original.name }} <UBadge v-if="row.original.isOwn" size="sm" color="neutral" variant="subtle">This browser</UBadge></p><p class="text-xs">{{ row.original.about }} · {{ row.original.seen }}</p></template>
            <template #administrator-cell="{ row }"><USwitch v-model="row.original.administrator" :disabled="row.original.isOwn" :aria-label="`${row.original.name} is an administrator`" /></template>
            <template #enabled-cell="{ row }"><USwitch v-model="row.original.enabled" :disabled="row.original.isOwn" :aria-label="`${row.original.name} is enabled`" /></template>
            <template #more-cell="{ row }"><UDropdownMenu :items="itemsFor(row.original)" :content="{ align: 'end' }"><UButton icon="i-f1-more" color="neutral" variant="ghost" :aria-label="`More about ${row.original.name}`" /></UDropdownMenu></template>
          </UTable>
        </UCard>
        <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0 divide-y divide-default', header: 'py-3 sm:py-3' }">
          <template #header><p class="font-semibold text-highlighted">Plugins</p></template>
          <div v-for="plugin in plugins" :key="plugin.id" class="flex items-center gap-4 px-4 py-3 sm:px-6"><UAvatar :icon="`i-f1-${plugin.icon}`" /><div class="min-w-0 flex-1"><p class="text-sm font-medium text-highlighted">{{ plugin.name }}</p><p class="text-xs" :class="plugin.problem ? 'text-error' : 'text-muted'">{{ plugin.problem || plugin.about }}</p></div><USwitch v-model="plugin.enabled" :aria-label="`${plugin.name} is enabled`" /></div>
        </UCard>
      </div>
      <UModal v-model:open="isAsking" :title="`Remove ${chosen?.name}?`" description="It is disconnected at once, and must ask to be approved again." :ui="{ footer: 'justify-end' }"><template #footer><UButton color="neutral" variant="subtle" label="Cancel" @click="isAsking = false" /><UButton color="error" label="Remove" @click="remove" /></template></UModal>
    </template>
  </UDashboardPanel>
</template>
