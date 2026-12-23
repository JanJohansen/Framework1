<script setup lang="ts">
// PROTOTYPE. Four versions of the architecture view in the real main frame. `?variant=` chooses one.
import { computed, onUnmounted, ref, watch } from "vue";
import { useViewPath, ViewTemplate } from "@f1/sdk/vue";
import { objects, programs, showsAway, useTraffic } from "./made-up.ts";
import BetweenDetails from "./BetweenDetails.vue";
import { nameOfEnd, opened, passSecond, programOf, units } from "./connections.ts";
import ObjectDetails from "./ObjectDetails.vue";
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
const variants: Record<string, typeof VariantA> = { A: VariantA, B: VariantB as typeof VariantA, C: VariantC as typeof VariantA, D: VariantD as unknown as typeof VariantA };
const given = new URLSearchParams(location.search).get("variant") ?? "A";
const variant = ref(given in variants ? given : "A");
const object = computed(() => objects.find(({ id }) => id === path));
const program = computed(() => programs.value.find(({ name }) => `client/${name}` === path));
/** The two ends of a line in version D. */
const line = computed(() => (path?.startsWith("between/") ? path.slice(8).split(">") : undefined));
const rightOpen = ref(true);
/** Something inside a program in version D. The program is opened, so that it can be seen. */
const unit = computed(() => units.find(({ id }) => `inside/${id}` === path)?.id);
watch(unit, (id) => id && opened.add(programOf(id)), { immediate: true });
watch(() => path, () => (rightOpen.value = true));
</script>

<template>
  <ViewTemplate v-model:right-open="rightOpen" title="Explorer" left-title="Architecture" :right-title="object?.name ?? program?.title ?? (unit && nameOfEnd(unit)) ?? (line && nameOfEnd(line[0]!))" edge-to-edge>
    <template #left>
      <button type="button" class="quiet choice" :aria-pressed="!object" @click="changePath()">All programs</button>
      <h2>The path of an object</h2>
      <button v-for="one in objects" :key="one.id" type="button" class="quiet choice" :aria-pressed="one.id === path" @click="changePath(one.id)">{{ one.name }}</button>
    </template>
    <template #toolbar><label><input v-model="showsAway" type="checkbox" /> Show those that are not connected</label></template>
    <component :is="variants[variant]" :object="object" :selected="program?.name" v-bind="variant === 'D' ? { unit } : {}" @select="(name: string) => changePath(`client/${name}`)" v-on="variant === 'D' ? { between: (from: string, to: string) => changePath(`between/${from}>${to}`), inside: (id: string) => changePath(`inside/${id}`) } : {}" />
    <PrototypeBar v-model="variant" />
    <template v-if="object || program || line || unit" #right>
      <ObjectDetails v-if="object" :key="object.id" :object="object" @open="changePath" />
      <ProgramDetails v-else-if="program" :key="program.name" :program="program" @open="changePath" />
      <UnitDetails v-else-if="unit" :key="unit" :unit="unit" @open="changePath" />
      <BetweenDetails v-else-if="line" :from="line[0]!" :to="line[1]!" @open="changePath" />
    </template>
    <template #footer>Made-up data</template>
  </ViewTemplate>
</template>

<style scoped>
.choice { text-align: left; width: 100%; }
.choice[aria-pressed="true"] { background: var(--f1-selected); }
label { align-items: center; display: flex; gap: 0.4rem; }
</style>
