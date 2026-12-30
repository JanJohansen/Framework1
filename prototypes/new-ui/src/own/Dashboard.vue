<script setup lang="ts">
import DayGraph from "../DayGraph.vue";
import Icon from "../Icon.vue";
import { climates, lamps, lampText, lightOf, outlets, pump, stateText, turnAllOff } from "../home";
import Slide from "./Slide.vue";
</script>
<template>
  <div class="board">
    <div class="heading"><h2>Lamps</h2><button @click="turnAllOff">Turn all off</button></div>
    <section class="grid">
      <article v-for="lamp in lamps" :key="lamp.id" class="card lamp" :class="{ on: lamp.on }" :style="{ '--light': lightOf(lamp) }">
        <div class="top"><span class="sign"><Icon name="lamp" /></span><div class="name"><h3>{{ lamp.name }}</h3><small>{{ lampText(lamp) }}</small></div><input v-model="lamp.on" type="checkbox" role="switch" :aria-label="lamp.name" /></div>
        <Slide v-model="lamp.brightness" :label="`Brightness of ${lamp.name}`" :min="1" :disabled="!lamp.on" />
      </article>
      <article v-for="outlet in outlets" :key="outlet.id" class="card lamp" :class="{ on: outlet.on }" style="--light: var(--accent)">
        <div class="top"><span class="sign"><Icon name="outlet" /></span><div class="name"><h3>{{ outlet.name }}</h3><small>{{ stateText(outlet.on) }}</small></div><input v-model="outlet.on" type="checkbox" role="switch" :aria-label="outlet.name" /></div>
        <p class="power">{{ outlet.on ? outlet.power : 0 }} <small>W</small></p>
      </article>
    </section>
    <div class="heading"><h2>Heating</h2></div>
    <section class="grid">
      <article class="card graph"><div class="row"><div><h3>Heat pump</h3><small>Temperature, the last day</small></div><p class="number">{{ pump.temperature }} <small>°C</small></p></div><DayGraph /></article>
      <article v-for="each in climates" :key="each.id" class="card value"><h3>{{ each.name }}</h3><p class="number">{{ each.temperature }} <small>°C</small></p><small>{{ each.humidity }} % humidity</small></article>
      <article class="card value"><h3>Wanted</h3><p class="number">{{ pump.wanted }} <small>°C</small></p><Slide v-model="pump.wanted" label="Wanted temperature" :min="16" :max="25" /></article>
      <article class="card value"><h3>Running</h3><p class="number">{{ pump.running }}</p><small>Heat pump</small></article>
      <article class="card value"><h3>Mode</h3><p class="number">{{ pump.mode }}</p><small>Heat pump</small></article>
    </section>
  </div>
</template>
<style scoped>
.board { display: grid; gap: calc(var(--step) * 3); margin: 0 auto; max-width: 90rem; padding: calc(var(--step) * 5); }
.heading { align-items: center; display: flex; justify-content: space-between; min-height: var(--control); }
.heading:not(:first-child) { margin-top: calc(var(--step) * 4); }
.grid { display: grid; gap: calc(var(--step) * 3); grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); }
.card { padding: calc(var(--step) * 4); }
.lamp { display: grid; gap: calc(var(--step) * 3); }
.top, .row { align-items: center; display: flex; gap: calc(var(--step) * 3); }
.name { flex: 1; min-width: 0; }
.name small { display: block; }
.sign { background: var(--raised); border-radius: 50%; color: var(--quiet); display: grid; font-size: 1.125rem; height: 2.5rem; place-items: center; transition: 0.2s; width: 2.5rem; }
.on .sign { background: color-mix(in srgb, var(--light) 24%, transparent); color: var(--light); }
.on { --fill: var(--light); }
.on input[type="checkbox"] { background: var(--light); }
.lamp:not(.on) input[type="range"] { opacity: 0.35; }
.power { height: 1.5rem; }
.number { font-size: var(--number); font-variant-numeric: tabular-nums; font-weight: 600; line-height: 1.2; }
.number small { font-size: var(--normal); font-weight: 400; }
.value { display: flex; flex-direction: column; gap: var(--step); }
.value h3 { color: var(--quiet); font-weight: 400; }
.graph { display: grid; gap: calc(var(--step) * 4); grid-column: span 2; grid-row: span 2; }
.row { justify-content: space-between; }
@media (max-width: 700px) { .board { padding: 1rem; } .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .lamp, .graph { grid-column: 1 / -1; grid-row: auto; } }
</style>
