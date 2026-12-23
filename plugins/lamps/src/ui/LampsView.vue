<script setup lang="ts">
import { computed, ref } from "vue";
import { light } from "@f1/sdk";
import { useF1, ViewTemplate } from "@f1/sdk/vue";
import LampRow from "./LampRow.vue";
import { lampParts } from "./lamp.ts";
import { groupByRoom } from "./rooms.ts";

const f1 = useF1();
const lamps = f1.subscribe({ type: light }, lampParts);
const rooms = computed(() => groupByRoom(Object.values(lamps.data)));

/** So that the view does not say that there are no lamps before it knows. */
const isLoaded = ref(false);
lamps.ready.then(() => (isLoaded.value = true));
</script>

<template>
  <ViewTemplate title="Lamps">
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="rooms.length === 0">There are no lamps.</p>
    <template v-else>
      <section v-for="{ room, objects } in rooms" :key="room ?? ''">
        <h2>{{ room ?? "No room" }}</h2>
        <ul>
          <LampRow v-for="lamp in objects" :key="lamp.id" :lamp="lamp" />
        </ul>
      </section>
    </template>
  </ViewTemplate>
</template>

<style scoped>
h2 {
  font-size: 1.1rem;
  margin: 1.5rem 0 0.25rem;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
</style>
