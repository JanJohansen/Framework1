<script setup lang="ts">
import DayGraph from "../DayGraph.vue";
import { climates, lamps, lampText, lightOf, onCount, outlets, pump, stateText, turnAllOff } from "../home";
</script>
<template>
  <UDashboardPanel id="dashboard">
    <template #header><UDashboardNavbar title="Living room"><template #right><UBadge class="max-sm:hidden" color="neutral" variant="subtle">{{ onCount }} lamps on</UBadge><UButton color="neutral" variant="subtle" @click="turnAllOff">Turn all off</UButton><UButton icon="i-f1-pencil" label="Edit" /></template></UDashboardNavbar></template>
    <template #body>
      <h2 class="text-lg font-semibold text-highlighted">Lamps</h2>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <UCard v-for="lamp in lamps" :key="lamp.id" variant="subtle">
          <div class="flex items-center gap-3"><UIcon name="i-f1-lamp" class="size-6" :class="!lamp.on && 'text-dimmed'" :style="lamp.on && { color: lightOf(lamp) }" /><div class="min-w-0 flex-1"><p class="truncate font-medium text-highlighted">{{ lamp.name }}</p><p class="text-sm text-muted">{{ lampText(lamp) }}</p></div><USwitch v-model="lamp.on" :aria-label="lamp.name" /></div>
          <USlider v-model="lamp.brightness" class="mt-5" :min="1" :disabled="!lamp.on" :aria-label="`Brightness of ${lamp.name}`" />
        </UCard>
        <UCard v-for="outlet in outlets" :key="outlet.id" variant="subtle">
          <div class="flex items-center gap-3"><UIcon name="i-f1-outlet" class="size-6" :class="outlet.on ? 'text-primary' : 'text-dimmed'" /><div class="min-w-0 flex-1"><p class="truncate font-medium text-highlighted">{{ outlet.name }}</p><p class="text-sm text-muted">{{ stateText(outlet.on) }}<template v-if="outlet.on">, {{ outlet.power }} W</template></p></div><USwitch v-model="outlet.on" :aria-label="outlet.name" /></div>
        </UCard>
      </div>
      <h2 class="mt-2 text-lg font-semibold text-highlighted">Heating</h2>
      <div class="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <UCard variant="subtle" class="col-span-2 row-span-2"><div class="mb-4 flex justify-between"><div><p class="font-medium text-highlighted">Heat pump</p><p class="text-sm text-muted">Temperature, the last day</p></div><p class="text-3xl font-semibold text-highlighted">{{ pump.temperature }} <span class="text-base font-normal text-muted">°C</span></p></div><DayGraph /></UCard>
        <UCard v-for="each in climates.slice(0, 2)" :key="each.id" variant="subtle"><p class="text-sm text-muted">{{ each.name }}</p><p class="mt-1 text-2xl font-semibold text-highlighted">{{ each.temperature }} °C</p><p class="text-sm text-muted">{{ each.humidity }} % humidity</p></UCard>
        <UCard variant="subtle"><p class="text-sm text-muted">Wanted</p><p class="mt-1 text-2xl font-semibold text-highlighted">{{ pump.wanted }} °C</p><USlider v-model="pump.wanted" class="mt-3" :min="16" :max="25" aria-label="Wanted temperature" /></UCard>
        <UCard variant="subtle"><p class="text-sm text-muted">Running</p><p class="mt-1 text-2xl font-semibold text-highlighted">{{ pump.running }}</p><p class="text-sm text-muted">Mode: {{ pump.mode }}</p></UCard>
      </div>
    </template>
  </UDashboardPanel>
</template>
