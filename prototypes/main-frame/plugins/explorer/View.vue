<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useHome, ViewTemplate } from "../../sdk/index.ts";
// What is selected is a part of the web address, so that a link or the search can open it.
const { path } = defineProps<{ path?: string }>();
const home = useHome();
const search = ref("");
const type = ref<string>();
const selected = ref<any>();
const rightOpen = ref(false);
const types = computed(() => [...new Set<string>(home.objects.flatMap((object: any) => object.types))].sort());
const count = (name: string) => home.objects.filter((object: any) => object.types.includes(name)).length;
const shown = computed(() => home.objects.filter((object: any) => (!type.value || object.types.includes(type.value)) && `${object.id} ${object.name}`.toLowerCase().includes(search.value.toLowerCase())));
watch(() => path, () => { selected.value = home.objects.find((object: any) => object.id === path); rightOpen.value = !!selected.value; }, { immediate: true });
function select(object: any) { location.hash = `#/explorer/${object.id}`; rightOpen.value = true; }
</script>

<template>
  <ViewTemplate v-model:right-open="rightOpen" title="Explorer" left-title="Types" :right-title="selected?.name">
    <template #left>
      <ul class="types">
        <li><button class="quiet" :class="{ chosen: !type }" @click="type = undefined">All types<small>{{ home.objects.length }}</small></button></li>
        <li v-for="name in types" :key="name"><button class="quiet" :class="{ chosen: type === name }" @click="type = name">{{ name }}<small>{{ count(name) }}</small></button></li>
      </ul>
    </template>
    <template #toolbar><input v-model="search" type="search" placeholder="Search by name or ID" aria-label="Search" /></template>
    <table>
      <thead><tr><th>Name</th><th>ID</th><th>Owner</th></tr></thead>
      <tbody>
        <tr v-for="object in shown" :key="object.id" :class="{ chosen: selected === object }" @click="select(object)">
          <td><button class="quiet" @click.stop="select(object)">{{ object.name }}</button></td><td class="id">{{ object.id }}</td><td>{{ object.owner }}</td>
        </tr>
      </tbody>
    </table>
    <template v-if="selected" #right>
      <p class="id">{{ selected.id }}</p>
      <h2>Types</h2><p v-for="name in selected.types" :key="name">{{ name }}</p>
      <h2>Outputs</h2>
      <table><tbody><tr v-for="(value, name) in selected.outputs" :key="name"><td>{{ name }}</td><td>{{ value }} {{ selected.unit }}</td></tr></tbody></table>
      <p v-if="!Object.keys(selected.outputs).length">None</p>
    </template>
    <template #footer>{{ shown.length }} of {{ home.objects.length }} objects</template>
  </ViewTemplate>
</template>

<style scoped>
.types button { display: flex; gap: 0.5rem; justify-content: space-between; text-align: left; width: 100%; }
small, .id { color: var(--f1-quiet); }
.id { overflow-wrap: anywhere; }
.chosen { background: var(--f1-selected); }
tbody tr { cursor: pointer; }
td button { margin: -0.2rem -0.65rem; }
input { flex: 0 1 16rem; min-width: 0; }
</style>
