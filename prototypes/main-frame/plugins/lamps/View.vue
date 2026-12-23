<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useHome, ViewTemplate } from "../../sdk/index.ts";
const { path } = defineProps<{ path?: string }>();
const home = useHome();
const lamps = computed<any[]>(() => home.objects.filter((object: any) => object.types.includes("light@1")));
const rooms = computed(() => [...new Set(lamps.value.map(({ room }) => room))]);
const room = ref<string>();
const onlyOn = ref(false);
const selected = ref<any>();
const rightOpen = ref(false);
const shown = (name: string) => lamps.value.filter((lamp) => lamp.room === name && (!onlyOn.value || lamp.outputs.on));
const numberOn = (name: string) => lamps.value.filter((lamp) => lamp.room === name && lamp.outputs.on).length;
watch(() => path, () => { selected.value = lamps.value.find(({ id }) => id === path); rightOpen.value = !!selected.value; }, { immediate: true });
function select(lamp: any) { location.hash = `#/lamps/${lamp.id}`; rightOpen.value = true; }
</script>

<template>
  <ViewTemplate v-model:right-open="rightOpen" title="Lamps" left-title="Rooms" :right-title="selected?.name">
    <template #left>
      <ul class="rooms">
        <li><button class="quiet" :class="{ chosen: !room }" @click="room = undefined">All rooms</button></li>
        <li v-for="name in rooms" :key="name"><button class="quiet" :class="{ chosen: room === name }" @click="room = name">{{ name }}<small>{{ numberOn(name) }} on</small></button></li>
      </ul>
    </template>
    <template #toolbar>
      <select v-model="onlyOn" aria-label="Which lamps"><option :value="false">All lamps</option><option :value="true">Only those that are on</option></select>
      <button @click="lamps.forEach((lamp) => (lamp.outputs.on = false))">Turn all off</button>
    </template>
    <template v-for="name in room ? [room] : rooms" :key="name">
      <template v-if="shown(name).length">
        <h2>{{ name }}</h2>
        <ul>
          <li v-for="lamp in shown(name)" :key="lamp.id" class="lamp" :class="{ chosen: selected === lamp }">
            <button class="quiet name" @click="select(lamp)">{{ lamp.name }}</button>
            <span v-if="lamp.outputs.on && lamp.outputs.brightness" class="percent">{{ lamp.outputs.brightness }} %</span>
            <input v-model="lamp.outputs.on" type="checkbox" role="switch" :aria-label="lamp.name" />
          </li>
        </ul>
      </template>
    </template>
    <template v-if="selected" #right>
      <p class="row"><span>On</span><input v-model="selected.outputs.on" type="checkbox" role="switch" aria-label="On" /></p>
      <p v-if="selected.outputs.brightness !== undefined"><label>Brightness, {{ selected.outputs.brightness }} %<input v-model.number="selected.outputs.brightness" type="range" /></label></p>
      <h2>Room</h2><p>{{ selected.room }}</p>
      <h2>ID</h2><p class="id">{{ selected.id }}</p>
    </template>
    <template #footer>{{ room ?? "All rooms" }}</template>
  </ViewTemplate>
</template>

<style scoped>
.rooms button { display: flex; justify-content: space-between; text-align: left; width: 100%; }
small, .percent { color: var(--f1-quiet); }
.chosen { background: var(--f1-selected); }
.lamp { align-items: center; border-radius: var(--f1-radius); display: flex; gap: 0.75rem; padding: 0.15rem 0.5rem 0.15rem 0; }
.name { flex: 1; text-align: left; }
.row { align-items: center; display: flex; justify-content: space-between; }
label input { display: block; width: 100%; }
.id { overflow-wrap: anywhere; }
</style>
