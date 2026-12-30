<script setup lang="ts">
import DayGraph from "../DayGraph.vue";
import Icon from "../Icon.vue";
import { climates, lamps, lampText, lightOf, outlets, pump, stateText } from "../home";
</script>
<template>
  <div class="board">
    <h2 class="text-title-large">Lamps</h2>
    <div class="cards">
      <v-card v-for="lamp in lamps" :key="lamp.id" flat border>
        <v-card-item :title="lamp.name" :subtitle="lampText(lamp)"><template #prepend><v-avatar :color="lamp.on ? lightOf(lamp) : undefined" variant="tonal"><Icon name="lamp" /></v-avatar></template><template #append><v-switch v-model="lamp.on" :aria-label="lamp.name" /></template></v-card-item>
        <v-card-text class="pt-0"><v-slider v-model="lamp.brightness" :min="1" :max="100" :step="1" :disabled="!lamp.on" :aria-label="`Brightness of ${lamp.name}`" /></v-card-text>
      </v-card>
      <v-card v-for="outlet in outlets" :key="outlet.id" flat border>
        <v-card-item :title="outlet.name" :subtitle="outlet.on ? `${stateText(true)}, ${outlet.power} W` : stateText(false)"><template #prepend><v-avatar :color="outlet.on ? 'primary' : undefined" variant="tonal"><Icon name="outlet" /></v-avatar></template><template #append><v-switch v-model="outlet.on" :aria-label="outlet.name" /></template></v-card-item>
      </v-card>
    </div>
    <h2 class="text-title-large mt-4">Heating</h2>
    <div class="cards">
      <v-card flat border class="graph"><v-card-item title="Heat pump" subtitle="Temperature, the last day"><template #append><span class="text-headline-medium">{{ pump.temperature }} °C</span></template></v-card-item><v-card-text><DayGraph /></v-card-text></v-card>
      <v-card v-for="each in climates" :key="each.id" flat border :subtitle="each.name"><v-card-text><p class="text-headline-medium">{{ each.temperature }} °C</p>{{ each.humidity }} % humidity</v-card-text></v-card>
      <v-card flat border subtitle="Wanted"><v-card-text><p class="text-headline-medium">{{ pump.wanted }} °C</p><v-slider v-model="pump.wanted" :min="16" :max="25" :step="1" aria-label="Wanted temperature" /></v-card-text></v-card>
      <v-card flat border subtitle="Running"><v-card-text><p class="text-headline-medium">{{ pump.running }}</p>Mode: {{ pump.mode }}</v-card-text></v-card>
    </div>
  </div>
</template>
<style scoped>
.board { display: grid; gap: 16px; padding: 20px; }
.cards { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
.graph { grid-column: span 2; grid-row: span 2; }
@media (max-width: 700px) { .board { padding: 16px; } .cards { grid-template-columns: minmax(0, 1fr); } .graph { grid-column: auto; } }
</style>
