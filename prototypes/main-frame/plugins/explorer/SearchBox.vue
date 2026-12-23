<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useHome } from "../../sdk/index.ts";
const emit = defineEmits<{ done: [] }>();
const home = useHome();
const search = ref("");
const field = ref<HTMLInputElement>();
onMounted(() => field.value?.focus());
const found = computed<any[]>(() => search.value ? home.objects.filter((object: any) => `${object.id} ${object.name} ${object.room}`.toLowerCase().includes(search.value.toLowerCase())).slice(0, 8) : []);
function open(object: any) { location.hash = `#/explorer/${object.id}`; emit("done"); }
</script>

<template>
  <form @submit.prevent="found[0] && open(found[0])">
    <input ref="field" v-model="search" type="search" placeholder="Search by name, ID or room" aria-label="Search all objects" />
  </form>
  <ul><li v-for="object in found" :key="object.id"><button class="quiet" @click="open(object)">{{ object.name }}<small>{{ object.id }}</small></button></li></ul>
  <p v-if="search && !found.length">Nothing found.</p>
</template>

<style scoped>
input { width: 100%; }
li { margin-top: 0.25rem; }
li button { text-align: left; width: 100%; }
small { color: var(--f1-quiet); display: block; overflow-wrap: anywhere; white-space: normal; }
</style>
