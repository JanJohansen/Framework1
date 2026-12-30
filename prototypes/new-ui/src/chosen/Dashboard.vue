<script setup lang="ts">
import DayGraph from "../DayGraph.vue";
import Icon from "../Icon.vue";
import { climates, lamps, lightOf, outlets, pump, stateText } from "../home";
import Slide from "./Slide.vue";
const rooms = ["Living room", "Kitchen", "Office"].map((name) => ({ name, lamps: lamps.filter(({ room }) => room === name), outlets: outlets.filter(({ room }) => room === name), climate: climates.find((each) => each.name === name)! }));
/* One that does not answer, to see how that looks. */
const failing = "printer";
</script>
<template>
  <div class="board">
    <section v-for="room in rooms" :key="room.name" :style="{ '--cards': room.lamps.length + room.outlets.length }">
      <div class="heading"><h2>{{ room.name }}</h2><span><Icon name="warmth" />{{ room.climate.temperature }} °C</span><span><Icon name="drop" />{{ room.climate.humidity }} %</span></div>
      <div class="grid">
        <article v-for="lamp in room.lamps" :key="lamp.id" class="card lamp" :class="{ on: lamp.on }" :style="{ '--light': lightOf(lamp) }">
          <div class="top"><span class="sign"><Icon name="lamp" /></span><div class="name"><h3>{{ lamp.name }}</h3><small>{{ lamp.on ? `On, ${lamp.brightness} %, ${lamp.kelvin} K` : "Off" }}</small></div><input v-model="lamp.on" type="checkbox" role="switch" :aria-label="lamp.name" /></div>
          <Slide v-model="lamp.brightness" :label="`Brightness of ${lamp.name}`" :min="1" :disabled="!lamp.on" />
        </article>
        <article v-for="outlet in room.outlets" :key="outlet.id" class="card lamp" :class="{ on: outlet.on, failing: outlet.id === failing }" style="--light: var(--accent)">
          <template v-if="outlet.id === failing"><div class="top"><Icon name="warning" class="triangle" /><div class="name"><h3>{{ outlet.name }}</h3><p>Does not answer</p></div></div><small>Last seen 2026-12-30 14:05</small></template>
          <template v-else><div class="top"><span class="sign"><Icon name="outlet" /></span><div class="name"><h3>{{ outlet.name }}</h3><small>{{ stateText(outlet.on) }}</small></div><input v-model="outlet.on" type="checkbox" role="switch" :aria-label="outlet.name" /></div><p class="power">{{ outlet.on ? outlet.power : 0 }} <small>W</small></p></template>
        </article>
      </div>
    </section>
    <section style="--cards: 3">
      <div class="heading"><h2>Climate</h2></div>
      <div class="grid">
        <article v-for="each in climates" :key="each.id" class="card climate"><div class="row"><h3>{{ each.name }}</h3><p class="humidity"><Icon name="drop" />{{ each.humidity }}<small> %</small></p></div><p class="number large">{{ each.temperature }}<small> °C</small></p></article>
      </div>
    </section>
    <section style="--cards: 5">
      <div class="heading"><h2>Heat pump</h2></div>
      <div class="grid pump">
        <article class="card graph"><div class="row"><div><h3>Temperature</h3><small>The last day</small></div><p class="number">{{ pump.temperature }} <small>°C</small></p></div><DayGraph /></article>
        <article class="card value"><div class="row"><h3>Wanted</h3><p class="number">{{ pump.wanted }}<small> °C</small></p></div><Slide v-model="pump.wanted" label="Wanted temperature" :min="16" :max="25" /></article>
        <article class="card value row"><h3>Running</h3><p class="number">{{ pump.running }}</p></article>
        <article class="card value row"><h3>Mode</h3><p class="number">{{ pump.mode }}</p></article>
      </div>
    </section>
  </div>
</template>
<style scoped>
/* Five cards beside each other, and a room is as wide as its cards. */
.board { display: grid; gap: calc(var(--step) * 6) calc(var(--step) * 3); grid-template-columns: repeat(5, minmax(0, 1fr)); margin: 0 auto; max-width: 96rem; padding: calc(var(--step) * 5); }
section { display: grid; grid-column: span var(--cards); grid-template-rows: auto 1fr; min-width: 0; }
.grid { display: grid; gap: calc(var(--step) * 3); grid-template-columns: repeat(var(--cards), minmax(0, 1fr)); }
.heading { align-items: center; display: flex; gap: calc(var(--step) * 4); margin-bottom: calc(var(--step) * 2); min-height: 1.75rem; }
.heading span { align-items: center; color: var(--quiet); display: flex; gap: 0.25rem; }
.card { padding: calc(var(--step) * 4); transition: background 0.25s; }
.lamp { align-content: space-between; display: grid; gap: calc(var(--step) * 3); min-height: 7rem; }
.top, .row { align-items: center; display: flex; gap: calc(var(--step) * 3); }
.name { flex: 1; min-width: 0; }
.name small { display: block; }
.sign { background: var(--raised); border-radius: 50%; color: var(--quiet); display: grid; flex: none; font-size: 1.125rem; height: 2.5rem; place-items: center; width: 2.5rem; }
.on { --fill: var(--light); background: linear-gradient(150deg, color-mix(in oklab, var(--light) 32%, var(--card)), color-mix(in oklab, var(--light) 12%, var(--card))); border-color: color-mix(in oklab, var(--light) 35%, var(--card)); }
.on .sign { background: color-mix(in srgb, var(--light) 28%, transparent); color: var(--light); }
.on small { color: color-mix(in srgb, var(--text) 80%, var(--light)); }
.on input[type="checkbox"] { background: var(--light); }
.lamp:not(.on) input[type="range"] { opacity: 0.35; }
.failing { background: color-mix(in oklab, var(--bad) 20%, var(--card)); border: 2px solid var(--bad); }
.failing p { color: var(--bad); font-weight: 600; }
.failing small { color: var(--text); }
.triangle { color: var(--bad); font-size: 3rem; }
.power { font-size: 2.25rem; font-weight: 600; line-height: 1; }
.power small { font-size: var(--normal); font-weight: 400; }
.number { font-size: var(--number); font-variant-numeric: tabular-nums; font-weight: 600; line-height: 1.2; white-space: nowrap; }
.number small { font-size: var(--normal); font-weight: 400; letter-spacing: 0; }
.value { align-content: center; display: grid; padding-block: calc(var(--step) * 2); }
.value.row { display: flex; }
.value h3, .climate h3 { color: var(--quiet); font-weight: 400; }
.value .number { font-size: 2.25rem; line-height: 1; }
/* The numbers fill the card, whatever its width is, and the card is not higher than the others. */
.climate { container-type: inline-size; display: flex; flex-direction: column; justify-content: space-between; min-height: 7rem; overflow: hidden; padding: calc(var(--step) * 2.5) calc(var(--step) * 4); }
.climate p { font-variant-numeric: tabular-nums; line-height: 1; white-space: nowrap; }
.climate small { font-weight: 400; }
.climate .large { font-size: clamp(2.5rem, var(--number-width, 37cqi), 6rem); font-weight: 600; letter-spacing: -0.03em; line-height: 0.85; }
.climate .large small { font-size: 0.45em; }
.climate .humidity { align-items: baseline; display: flex; font-size: 1.5rem; gap: 0.15em; }
.climate .humidity .icon { align-self: center; color: var(--accent); font-size: 0.85em; }
.climate .humidity small { font-size: 0.65em; }
.graph { display: grid; gap: calc(var(--step) * 3); grid-column: span 4; grid-row: span 3; }
.graph :deep(.plot) { height: 9rem; }
.row { justify-content: space-between; }
@media (max-width: 1250px) {
  .board { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  section { grid-column: 1 / -1; }
  .grid { grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); }
  .grid.pump { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .graph { grid-column: span 2; }
}
@media (max-width: 700px) {
  .board { padding: 1rem; }
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lamp, .graph { grid-column: 1 / -1; }
  .graph, .value { grid-column: 1 / -1; grid-row: auto; }
  .climate:last-child { grid-column: 1 / -1; }
}
</style>
