<script setup lang="ts">
import { TabsContent, TabsIndicator, TabsList, TabsRoot, TabsTrigger, ToggleGroupItem, ToggleGroupRoot } from "reka-ui";
import { ref } from "vue";
import Icon from "../Icon.vue";
import Spark from "../Spark.vue";
import { found, outputText, portsIn, roomChoices, search, typeChoices, wantedRoom, wantedType } from "../home";
import Choice from "./Choice.vue";
import Slide from "./Slide.vue";
import Tip from "./Tip.vue";
import Toggle from "./Toggle.vue";
const part = ref("Objects");
const isListOpen = ref(false);
const pick = (now: unknown) => typeof now === "string" && now && (part.value = now);
</script>
<template>
  <div class="explorer" :class="{ listed: isListOpen }">
    <aside>
      <h1>Explorer</h1>
      <ToggleGroupRoot type="single" class="segments" :model-value="part" aria-label="Part" @update:model-value="pick"><ToggleGroupItem v-for="each in ['Objects', 'Programs', 'Architecture']" :key="each" :value="each">{{ each }}</ToggleGroupItem></ToggleGroupRoot>
      <input v-model="search" placeholder="Search" aria-label="Search" />
      <div class="filters"><Choice v-model="wantedType" label="Type" prefix="Type" :choices="typeChoices" /><Choice v-model="wantedRoom" label="Room" prefix="Room" :choices="roomChoices" /></div>
      <ul>
        <li v-for="each in found" :key="each.name"><button :aria-current="each.name === 'Reading lamp' || undefined" @click="isListOpen = false"><span>{{ each.name }}<small>{{ each.type }} · {{ each.room }}</small></span><small v-if="!each.isOnline" class="gone">Offline</small></button></li>
        <li v-if="!found.length" class="nothing"><p class="quiet">Nothing fits the search.</p><button @click="((search = ''), (wantedType = wantedRoom = 'All'))">Show all</button></li>
      </ul>
    </aside>
    <section class="object">
      <button class="back" @click="isListOpen = true"><Icon name="back" />Objects</button>
      <header><span class="sign"><Icon name="lamp" /></span><div><h1>Reading lamp</h1><p class="quiet"><i class="dot" />Online · Lamp · Living room</p></div></header>
      <TabsRoot default-value="control">
        <TabsList class="tabs"><TabsIndicator class="indicator" /><TabsTrigger value="control">Control</TabsTrigger><TabsTrigger value="links">Links</TabsTrigger><TabsTrigger value="about">About</TabsTrigger></TabsList>
        <TabsContent value="control" class="columns">
          <div v-for="group in (['control', 'setting'] as const)" :key="group" class="group">
            <h2>{{ group === "control" ? "Control" : "Settings" }}</h2>
            <div v-for="port in portsIn(group)" :key="port.key" class="port">
              <div class="line"><Tip :text="port.measured ? `Measured ${port.measured}` : 'Runs at once'"><span tabindex="0">{{ port.name }}</span></Tip><output>{{ outputText(port) }}</output>
                <Toggle v-if="port.type === 'boolean'" v-model="port.value" :label="port.name" />
                <Choice v-else-if="port.type === 'choice'" v-model="port.value" :label="port.name" :choices="port.choices!" />
                <label v-else-if="port.type === 'color'" class="color" :style="{ background: port.value }"><input v-model="port.value" type="color" :aria-label="port.name" /></label>
                <button v-else-if="port.type === 'call'">Run</button>
              </div>
              <Slide v-if="port.type === 'number'" v-model="port.value" :label="port.name" :min="port.min" :max="port.max" />
            </div>
          </div>
          <div class="group readings">
            <h2>Readings</h2>
            <div v-for="port in portsIn('reading')" :key="port.key" class="reading"><small>{{ port.name }}</small><b>{{ outputText(port) }}</b><Spark v-if="port.day" :values="port.day" /><small>{{ port.measured }}</small></div>
          </div>
        </TabsContent>
        <TabsContent value="links"><p class="empty"><Icon name="flow" />Nothing is linked to this lamp.<small>Links are drawn in Flows.</small></p></TabsContent>
        <TabsContent value="about"><p class="empty"><Icon name="lamp" />Philips LCA001<small>Through Home Assistant</small></p></TabsContent>
      </TabsRoot>
    </section>
  </div>
</template>
<style scoped>
.explorer { display: grid; grid-template-columns: 20rem minmax(0, 1fr); height: 100%; }
aside { border-right: 1px solid var(--line); display: flex; flex-direction: column; gap: calc(var(--step) * 2.5); min-height: 0; padding: calc(var(--step) * 6) calc(var(--step) * 4) 0; }
.segments { background: var(--bg); border-radius: var(--radius); display: flex; padding: 3px; }
.segments button { background: none; border-radius: calc(var(--radius) - 3px); color: var(--quiet); flex: 1; min-height: calc(var(--control) - 6px); padding: 0; }
.segments button[data-state="on"] { background: var(--over); color: var(--text); }
.filters { display: grid; gap: calc(var(--step) * 2); grid-template-columns: 1fr 1fr; }
ul { list-style: none; margin: 0 calc(var(--step) * -2); overflow: auto; padding-bottom: 1rem; }
li button { background: none; justify-content: space-between; padding: calc(var(--step) * 1.75) calc(var(--step) * 3); text-align: left; width: 100%; }
li button[aria-current] { background: var(--tile); }
li span small { display: block; }
.gone { color: var(--bad); }
.nothing { padding: 1rem; }
.object { overflow: auto; padding: calc(var(--step) * 7); }
.object > header { align-items: center; display: flex; gap: calc(var(--step) * 4); margin-bottom: calc(var(--step) * 6); }
.sign { background: color-mix(in srgb, #ffb866 20%, var(--tile)); border-radius: var(--radius); color: #ffb866; display: grid; font-size: 1.625rem; height: 3.5rem; place-items: center; width: 3.5rem; }
.dot { background: var(--good); border-radius: 50%; display: inline-block; height: 0.5rem; margin-right: 0.5rem; width: 0.5rem; }
.back { display: none; margin-bottom: 1rem; }
.tabs { border-bottom: 1px solid var(--line); display: flex; gap: calc(var(--step) * 6); margin-bottom: calc(var(--step) * 5); position: relative; }
.tabs button { background: none; border-radius: 0; color: var(--quiet); padding: 0; }
.tabs button[data-state="active"] { color: var(--text); font-weight: 600; }
.indicator { background: var(--accent); bottom: -1px; height: 2px; left: 0; position: absolute; transition: 0.18s; translate: var(--reka-tabs-indicator-position); width: var(--reka-tabs-indicator-size); }
.columns { align-items: start; display: grid; gap: calc(var(--step) * 4); grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr)); max-width: 70rem; }
.group { background: var(--tile); border-radius: var(--tile-radius); padding: calc(var(--step) * 5); }
.group h2 { margin-bottom: calc(var(--step) * 2); }
.port { padding: calc(var(--step) * 2) 0; }
.port + .port { border-top: 1px solid var(--line); }
.line { align-items: center; display: flex; gap: calc(var(--step) * 3); min-height: 2.25rem; }
output { color: var(--quiet); font-variant-numeric: tabular-nums; margin-left: auto; }
.group :deep(button:not([role="switch"])) { background: var(--over); }
.color { border-radius: var(--radius); cursor: pointer; height: 1.75rem; width: 2.625rem; }
.color input { height: 100%; opacity: 0; width: 100%; }
.readings { display: grid; gap: calc(var(--step) * 4); grid-column: 1 / -1; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); }
.readings h2 { grid-column: 1 / -1; margin: 0; }
.reading { display: grid; gap: var(--step); align-content: start; }
.reading b { font: 600 var(--large) / 1.3 var(--display); }
.empty { display: grid; gap: 0.25rem; padding: 4rem 1rem; place-items: center; }
.empty .icon { color: var(--quiet); font-size: 2rem; margin-bottom: 0.5rem; }
@media (max-width: 700px) {
  .explorer { grid-template-columns: minmax(0, 1fr); }
  aside, .listed .object { display: none; }
  .listed aside { border: 0; display: flex; }
  .back { display: inline-flex; }
  .object { padding: 1rem; }
  .columns { grid-template-columns: minmax(0, 1fr); }
}
</style>
