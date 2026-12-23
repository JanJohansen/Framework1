<script setup lang="ts">
// PROTOTYPE. The three parts of the Explorer in the real main frame. `?variant=` opens one: O for Objects, C for Programs and D for Architecture.
// A and B are the versions of the architecture that were not chosen.
import { computed, onUnmounted, ref, watch } from "vue";
import { useViewPath, ViewTemplate } from "@f1/sdk/vue";
import BetweenDetails from "./BetweenDetails.vue";
import { byId, catalogue, chosen, clear, drawable, search, shown } from "./catalogue.ts";
import { nameOfEnd, opened, passSecond, programOf, units } from "./connections.ts";
import { objects, programs, showsAway, useTraffic } from "./made-up.ts";
import ObjectDetails from "./ObjectDetails.vue";
import ObjectFilters from "./ObjectFilters.vue";
import ObjectPanel from "./ObjectPanel.vue";
import ObjectTable from "./ObjectTable.vue";
import ProgramDetails from "./ProgramDetails.vue";
import PrototypeBar from "./PrototypeBar.vue";
import UnitDetails from "./UnitDetails.vue";
import VariantA from "./VariantA.vue";
import VariantB from "./VariantB.vue";
import VariantC from "./VariantC.vue";
import VariantD from "./VariantD.vue";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
useTraffic();
const passing = setInterval(passSecond, 1000);
onUnmounted(() => clearInterval(passing));
clear();
const variants: Record<string, any> = { A: VariantA, B: VariantB, C: VariantC, D: VariantD };
const parts = { O: "Objects", C: "Programs", D: "Architecture" };
const given = new URLSearchParams(location.search).get("variant") ?? "O";
const variant = ref(given === "O" || given in variants ? given : "O");
watch(variant, () => {
  const url = new URL(location.href);
  url.searchParams.set("variant", variant.value);
  history.replaceState(history.state, "", url);
});
const listed = computed(() => byId.get(path ?? ""));
const object = computed(() => drawable(path));
const program = computed(() => programs.value.find(({ name }) => `client/${name}` === path));
/** Something inside a program in version D. The program is opened, so that it can be seen. */
const unit = computed(() => units.find(({ id }) => `inside/${id}` === path)?.id);
watch(unit, (id) => id && opened.add(programOf(id)), { immediate: true });
/** The two ends of a line in version D. */
const line = computed(() => (path?.startsWith("between/") ? path.slice(8).split(">") : undefined));
const rightOpen = ref(true);
watch(() => path, () => (rightOpen.value = true));
const isObjects = computed(() => variant.value === "O");
const title = computed(() => (isObjects.value ? listed.value?.name : (object.value?.name ?? program.value?.title ?? (unit.value && nameOfEnd(unit.value)) ?? (line.value && nameOfEnd(line.value[0]!)))));
function showOwned(name: string) {
  clear();
  chosen.owner = [name];
  variant.value = "O";
}
</script>

<template>
  <ViewTemplate v-model:right-open="rightOpen" title="Explorer" :left-title="isObjects ? 'Filters' : 'Architecture'" :right-title="title" edge-to-edge>
    <template #left>
      <ObjectFilters v-if="isObjects" />
      <template v-else>
        <button type="button" class="quiet choice" :aria-pressed="!object" @click="changePath()">All programs</button>
        <h2>The path of an object</h2>
        <button v-for="one in objects" :key="one.id" type="button" class="quiet choice" :aria-pressed="one.id === path" @click="changePath(one.id)">{{ one.name }}</button>
      </template>
    </template>
    <template #toolbar>
      <input v-if="isObjects" v-model="search" type="search" placeholder="Search" aria-label="Search all objects" />
      <label v-else><input v-model="showsAway" type="checkbox" /> Show those that are not connected</label>
      <div class="parts" role="group" aria-label="What to show"><button v-for="(name, key) in parts" :key="key" type="button" :aria-pressed="variant === key" @click="variant = key">{{ name }}</button></div>
    </template>
    <ObjectTable v-if="isObjects" :selected="path" @select="changePath" />
    <component :is="variants[variant]" v-else :object="object" :selected="program?.name" v-bind="variant === 'D' ? { unit } : {}" @select="(name: string) => changePath(`client/${name}`)" v-on="variant === 'D' ? { between: (from: string, to: string) => changePath(`between/${from}>${to}`), inside: (id: string) => changePath(`inside/${id}`) } : {}" />
    <PrototypeBar />
    <template v-if="title" #right>
      <ObjectPanel v-if="isObjects" :key="path" :object="listed!" @open="changePath" @draw="variant = 'D'" />
      <ObjectDetails v-else-if="object" :key="object.id" :object="object" @open="changePath" />
      <template v-else-if="program"><ProgramDetails :key="program.name" :program="program" @open="changePath" /><button v-if="program.owns" type="button" class="owned" @click="showOwned(program.name)">Show what it owns in Objects</button></template>
      <UnitDetails v-else-if="unit" :key="unit" :unit="unit" @open="changePath" />
      <BetweenDetails v-else-if="line" :from="line[0]!" :to="line[1]!" @open="changePath" />
    </template>
    <template #footer>{{ isObjects ? `${shown.length} of ${catalogue.length} objects` : "Made-up data" }}</template>
  </ViewTemplate>
</template>

<style scoped>
.choice { text-align: left; width: 100%; }
.choice[aria-pressed="true"] { background: var(--f1-selected); }
label { align-items: center; display: flex; gap: 0.4rem; }
input[type="search"] { flex: 0 1 14rem; min-width: 0; }
.parts { display: flex; }
.parts button { border-radius: 0; margin-left: -1px; }
.parts button:first-child { border-radius: var(--f1-radius) 0 0 var(--f1-radius); }
.parts button:last-child { border-radius: 0 var(--f1-radius) var(--f1-radius) 0; }
.parts button[aria-pressed="true"] { background: var(--f1-selected); }
.owned { margin-top: 0.75rem; }
</style>
