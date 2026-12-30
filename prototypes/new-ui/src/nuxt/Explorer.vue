<script setup lang="ts">
import { ref } from "vue";
import Spark from "../Spark.vue";
import { found, outputText, portsIn, roomChoices, search, typeChoices, wantedRoom, wantedType } from "../home";
const groups = [{ key: "control", name: "Control" }, { key: "reading", name: "Readings" }, { key: "setting", name: "Settings" }] as const;
const isListOpen = ref(false);
const views = ["Objects", "Programs", "Architecture"].map((label) => ({ label }));
const tabs = [{ label: "Control", slot: "control" }, { label: "Links", slot: "links" }, { label: "About", slot: "about" }];
</script>
<template>
  <UDashboardPanel id="objects" :default-size="24" :min-size="18" resizable :class="isListOpen ? 'max-lg:flex' : 'max-lg:hidden'">
    <template #header><UDashboardNavbar title="Explorer" /></template>
    <template #body>
      <UTabs :items="views" :content="false" size="sm" />
      <UInput v-model="search" icon="i-f1-search" placeholder="Search" />
      <div class="grid grid-cols-2 gap-2"><UFormField label="Type"><USelect v-model="wantedType" :items="typeChoices" class="w-full" /></UFormField><UFormField label="Room"><USelect v-model="wantedRoom" :items="roomChoices" class="w-full" /></UFormField></div>
      <div class="-mx-2 grid gap-0.5">
        <UButton v-for="each in found" :key="each.name" color="neutral" :variant="each.name === 'Reading lamp' ? 'soft' : 'ghost'" class="justify-start text-left" @click="isListOpen = false"><UChip :color="each.isOnline ? 'success' : 'error'" standalone inset /><span>{{ each.name }}<span class="block text-xs font-normal text-muted">{{ each.type }} · {{ each.room }}</span></span></UButton>
        <p v-if="!found.length" class="p-4 text-center text-muted">Nothing fits the search.</p>
      </div>
    </template>
  </UDashboardPanel>
  <UDashboardPanel id="object" :class="isListOpen && 'max-lg:hidden'">
    <template #header><UDashboardNavbar title="Reading lamp" :toggle="false"><template #leading><UButton class="lg:hidden" color="neutral" variant="ghost" icon="i-f1-back" aria-label="Objects" @click="isListOpen = true" /></template><template #trailing><UBadge color="success" variant="subtle">Online</UBadge></template><template #right><span class="text-sm text-muted">Lamp · Living room</span></template></UDashboardNavbar></template>
    <template #body>
      <UTabs :items="tabs" variant="link" :ui="{ content: 'pt-4 grid gap-4' }">
        <template #control>
          <UCard v-for="group in groups" :key="group.key" variant="subtle" :ui="{ body: 'p-0 sm:p-0 divide-y divide-default', header: 'py-3 sm:py-3' }">
            <template #header><p class="font-semibold text-highlighted">{{ group.name }}</p></template>
            <div v-for="port in portsIn(group.key)" :key="port.key" class="grid min-h-13 grid-cols-[7rem_minmax(0,1fr)_4.5rem] items-center gap-4 px-4 sm:px-6 xl:grid-cols-[11rem_minmax(0,1.5fr)_6rem_minmax(0,1fr)_6rem]">
              <span class="text-sm">{{ port.name }}</span>
              <span>
                <template v-if="port.hasInput">
                  <USwitch v-if="port.type === 'boolean'" v-model="port.value" :aria-label="port.name" />
                  <USlider v-else-if="port.type === 'number'" v-model="port.value" :min="port.min" :max="port.max" :aria-label="port.name" />
                  <USelect v-else-if="port.type === 'choice'" v-model="port.value" :items="port.choices" class="w-full max-w-40" :aria-label="port.name" />
                  <UPopover v-else-if="port.type === 'color'"><UButton color="neutral" variant="outline" :aria-label="port.name"><span class="h-4 w-8 rounded-sm" :style="{ background: port.value }" /></UButton><template #content><UColorPicker v-model="port.value" class="p-2" /></template></UPopover>
                  <UButton v-else color="neutral" variant="subtle" size="sm">Run</UButton>
                </template>
              </span>
              <span class="text-right text-sm font-medium tabular-nums text-highlighted xl:text-left">{{ outputText(port) }}</span>
              <span class="max-xl:hidden"><Spark v-if="port.day" :values="port.day" /></span>
              <span class="text-right text-xs text-muted max-xl:hidden">{{ port.measured }}</span>
            </div>
          </UCard>
        </template>
        <template #links><UEmpty icon="i-f1-flow" title="Nothing is linked to this lamp" description="Links are drawn in Flows." /></template>
        <template #about><UEmpty icon="i-f1-lamp" title="Philips LCA001" description="Through Home Assistant" /></template>
      </UTabs>
    </template>
  </UDashboardPanel>
</template>
