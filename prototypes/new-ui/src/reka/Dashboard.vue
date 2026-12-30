<script setup lang="ts">
import DayGraph from "../DayGraph.vue";
import Icon from "../Icon.vue";
import { climates, lamps, lampText, lightOf, onCount, outlets, pump, stateText, turnAllOff } from "../home";
import Slide from "./Slide.vue";
import Tip from "./Tip.vue";
import Toggle from "./Toggle.vue";
const rooms = ["Living room", "Kitchen", "Office"].map((name) => ({ name, lamps: lamps.filter(({ room }) => room === name), outlets: outlets.filter(({ room }) => room === name), climate: climates.find((each) => each.name === name) }));
</script>
<template>
  <div class="board">
    <header><div><h1>Home</h1><p class="quiet">{{ onCount ? `${onCount} lamps on` : "All lamps off" }} · {{ pump.temperature }} °C inside</p></div><button :disabled="!onCount" @click="turnAllOff">Turn all off</button><Tip text="Edit the dashboard"><button class="only-icon" aria-label="Edit"><Icon name="pencil" /></button></Tip></header>
    <div class="rooms"><section v-for="room in rooms" :key="room.name">
      <div class="room"><h2>{{ room.name }}</h2><span v-if="room.climate"><Icon name="warmth" />{{ room.climate.temperature }} °C</span><span v-if="room.climate"><Icon name="drop" />{{ room.climate.humidity }} %</span></div>
      <div class="tiles">
        <article v-for="lamp in room.lamps" :key="lamp.id" class="tile" :class="{ on: lamp.on }" :style="{ '--fill': lightOf(lamp) }">
          <div class="top"><Icon name="lamp" class="sign" /><Toggle v-model="lamp.on" :label="lamp.name" /></div>
          <div><h3>{{ lamp.name }}</h3><small>{{ lampText(lamp) }}</small></div>
          <Slide v-model="lamp.brightness" large :label="`Brightness of ${lamp.name}`" :min="1" :disabled="!lamp.on" />
        </article>
        <article v-for="outlet in room.outlets" :key="outlet.id" class="tile" :class="{ on: outlet.on }" style="--fill: var(--good)">
          <div class="top"><Icon name="outlet" class="sign" /><Toggle v-model="outlet.on" :label="outlet.name" /></div>
          <div><h3>{{ outlet.name }}</h3><small>{{ stateText(outlet.on) }}<template v-if="outlet.on">, {{ outlet.power }} W</template></small></div>
        </article>
      </div>
    </section></div>
    <section>
      <div class="room"><h2>Heating</h2></div>
      <div class="heating">
        <article class="tile graph"><div class="top"><div><h3>Heat pump</h3><small>The last day</small></div><p class="number">{{ pump.temperature }}<small> °C</small></p></div><DayGraph /></article>
        <article class="tile wanted"><h3>Wanted</h3><p class="number">{{ pump.wanted }}<small> °C</small></p><Slide v-model="pump.wanted" label="Wanted temperature" :min="16" :max="25" /></article>
        <article class="tile facts"><p><span class="quiet">Running</span><b>{{ pump.running }}</b></p><p><span class="quiet">Mode</span><b>{{ pump.mode }}</b></p></article>
      </div>
    </section>
  </div>
</template>
<style scoped>
.board { display: grid; gap: calc(var(--step) * 7); margin: 0 auto; max-width: 84rem; padding: calc(var(--step) * 7); }
header { align-items: center; display: flex; gap: 0.5rem; }
header > div { flex: 1; }
.room { align-items: center; display: flex; gap: calc(var(--step) * 4); margin-bottom: calc(var(--step) * 3); }
.room span { align-items: center; color: var(--quiet); display: flex; gap: 0.25rem; }
.tiles { display: grid; gap: calc(var(--step) * 3); grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr)); }
.rooms { display: grid; gap: calc(var(--step) * 7); grid-template-columns: repeat(6, minmax(0, 1fr)); }
.rooms section { grid-column: span 3; }
.rooms section:first-child { grid-column: 1 / -1; }
.tile { background: var(--tile); border-radius: var(--tile-radius); display: flex; flex-direction: column; gap: calc(var(--step) * 3); padding: calc(var(--step) * 4); transition: background 0.25s; }
.tile.on { background: linear-gradient(150deg, color-mix(in oklab, var(--fill) 30%, var(--tile)), color-mix(in oklab, var(--fill) 9%, var(--tile))); }
.top { align-items: center; display: flex; justify-content: space-between; }
.sign { color: var(--quiet); font-size: 1.375rem; }
.on .sign { color: var(--fill); }
.on small { color: color-mix(in srgb, var(--text) 78%, var(--fill)); }
.tile h3 + small { display: block; }
.heating { display: grid; gap: calc(var(--step) * 3); grid-template: 1fr auto / minmax(0, 2fr) minmax(14rem, 1fr); }
.graph { grid-row: 1 / 3; }
.wanted { justify-content: space-between; }
.number { font: 600 var(--number) / 1.1 var(--display); font-variant-numeric: tabular-nums; }
.number small { font-size: var(--normal); font-weight: 400; }
.facts p { display: flex; justify-content: space-between; }
@media (max-width: 700px) {
  .board { gap: 1.5rem; padding: 1.25rem 1rem; }
  .rooms { gap: 1.5rem; }
  .rooms section { grid-column: 1 / -1; }
  .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .heating { grid-template: auto / minmax(0, 1fr); }
  .graph { grid-row: auto; }
}
</style>
