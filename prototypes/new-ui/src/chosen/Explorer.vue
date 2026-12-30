<script setup lang="ts">
import { ref } from "vue";
import Icon from "../Icon.vue";
import Spark from "../Spark.vue";
import { found, outputText, portsIn, roomChoices, search, typeChoices, wantedRoom, wantedType } from "../home";
import Slide from "./Slide.vue";
const groups = [{ key: "control", name: "Control" }, { key: "reading", name: "Readings" }, { key: "setting", name: "Settings" }] as const;
/* Those that do not answer. */
const failing = ["Hall lamp", "Printer outlet"];
const tab = ref("Control");
const isListOpen = ref(false);
</script>
<template>
  <div class="explorer" :class="{ listed: isListOpen }">
    <aside>
      <div class="filters">
        <input v-model="search" placeholder="Search" aria-label="Search" />
        <label><small>Type</small><select v-model="wantedType"><option v-for="each in typeChoices" :key="each">{{ each }}</option></select></label>
        <label><small>Room</small><select v-model="wantedRoom"><option v-for="each in roomChoices" :key="each">{{ each }}</option></select></label>
      </div>
      <ul>
        <li v-for="each in found" :key="each.name"><button :class="{ failing: failing.includes(each.name) }" :aria-current="each.name === 'Reading lamp' || undefined" @click="isListOpen = false"><Icon v-if="failing.includes(each.name)" name="warning" class="fails" /><span v-else class="dot" /><span>{{ each.name }}<small v-if="failing.includes(each.name)" class="fails">Does not answer</small><small v-else>{{ each.type }} · {{ each.room }}</small></span></button></li>
        <li v-if="!found.length" class="nothing quiet">Nothing fits. <button @click="((search = ''), (wantedType = wantedRoom = 'All'))">Show all</button></li>
      </ul>
    </aside>
    <section class="object">
      <button class="back" @click="isListOpen = true"><Icon name="back" />Objects</button>
      <header><h1>Reading lamp</h1><p class="quiet">Lamp in the Living room · <span class="online">Online</span></p></header>
      <div role="tablist"><button v-for="each in ['Control', 'Links', 'About']" :key="each" role="tab" :aria-selected="tab === each" @click="tab = each">{{ each }}</button></div>
      <template v-if="tab === 'Control'">
        <div v-for="group in groups" :key="group.key" class="card ports" :class="group.key">
          <div class="line head"><h2>{{ group.name }}</h2><small>{{ group.key === "reading" ? "" : "Input" }}</small><small>Output</small><small class="day">Last day</small><small class="when">Measured</small></div>
          <div v-for="port in portsIn(group.key)" :key="port.key" class="line">
            <span>{{ port.name }}</span>
            <span class="input">
              <template v-if="port.hasInput">
                <input v-if="port.type === 'boolean'" v-model="port.value" type="checkbox" role="switch" :aria-label="port.name" />
                <Slide v-else-if="port.type === 'number'" v-model="port.value" :label="port.name" :min="port.min" :max="port.max" />
                <select v-else-if="port.type === 'choice'" v-model="port.value" :aria-label="port.name"><option v-for="each in port.choices" :key="each">{{ each }}</option></select>
                <input v-else-if="port.type === 'color'" v-model="port.value" type="color" :aria-label="port.name" />
                <button v-else>Run</button>
              </template>
            </span>
            <span class="output"><i v-if="port.type === 'color'" :style="{ background: port.value }" />{{ outputText(port) }}</span>
            <span class="day"><Spark v-if="port.day" :values="port.day" /></span>
            <small class="when">{{ port.measured }}</small>
          </div>
        </div>
      </template>
      <p v-else class="card empty quiet">{{ tab === "Links" ? "Nothing is linked to this lamp. Links are drawn in Flows." : "Made by Philips, model LCA001, through Home Assistant." }}</p>
    </section>
  </div>
</template>
<style scoped>
.explorer { display: grid; grid-template-columns: 18rem minmax(0, 1fr); height: 100%; }
aside { border-right: 1px solid var(--line); display: flex; flex-direction: column; min-height: 0; }
.filters { display: grid; gap: calc(var(--step) * 2); grid-template-columns: 1fr 1fr; padding: calc(var(--step) * 4); }
.filters > input { grid-column: 1 / 3; }
.filters label, .filters select { min-width: 0; width: 100%; }
ul { list-style: none; overflow: auto; padding: 0 calc(var(--step) * 2) 1rem; }
li button { background: none; display: flex; gap: calc(var(--step) * 3); justify-content: start; line-height: 1.25; min-height: 0; padding: var(--step) calc(var(--step) * 3); text-align: left; width: 100%; }
li small { display: block; }
li button[aria-current] { background: color-mix(in srgb, var(--accent) 18%, transparent); }
.nothing { padding: 1rem; }
.nothing button { background: none; color: var(--accent); }
.dot { background: var(--good); border-radius: 50%; flex: none; height: 0.4375rem; width: 0.4375rem; }
.dot { margin-inline: 0.40625rem; }
.failing:not([aria-current]) { background: color-mix(in oklab, var(--bad) 17%, transparent); }
.fails { color: var(--bad); font-weight: 600; }
.icon.fails { height: 1.25rem; width: 1.25rem; }
.object { container-type: inline-size; display: grid; gap: calc(var(--step) * 4); align-content: start; overflow: auto; padding: calc(var(--step) * 6); }
.online { color: var(--good); }
.back { display: none; justify-self: start; }
.ports { padding: calc(var(--step) * 2) 0; }
.line { align-items: center; display: grid; gap: calc(var(--step) * 5); grid-template-columns: 10rem minmax(8rem, 1.4fr) minmax(5rem, 0.6fr) minmax(4rem, 0.6fr) 6rem; min-height: calc(var(--control) + var(--step) * 2.5); padding: 0 calc(var(--step) * 4); }
.head { min-height: var(--control); }
.input { display: flex; }
.input select { min-width: 9rem; }
.output { align-items: center; display: flex; font-variant-numeric: tabular-nums; font-weight: 600; gap: 0.5rem; }
.output i { border-radius: 50%; height: 0.875rem; width: 0.875rem; }
.when { text-align: right; }
.empty { padding: calc(var(--step) * 6); }
input[type="color"] { background: none; border: 0; border-radius: var(--radius); cursor: pointer; height: 1.75rem; padding: 0; width: 3.5rem; }
input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
input[type="color"]::-webkit-color-swatch { border: 0; border-radius: calc(var(--radius) - 2px); }
@container (max-width: 44rem) {
  .line { gap: calc(var(--step) * 3); grid-template-columns: 7rem minmax(0, 1fr) auto; }
  .day, .when { display: none; }
  .output { justify-content: end; min-width: 3.5rem; }
}
@media (max-width: 700px) {
  .explorer { grid-template-columns: minmax(0, 1fr); }
  aside, .listed .object { display: none; }
  .listed aside { border: 0; display: flex; }
  li button { min-height: var(--control); }
  .back { display: inline-flex; }
  .object { padding: 1rem; }
}
</style>
