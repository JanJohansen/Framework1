<script setup lang="ts">
import { computed, ref } from "vue";
import { light } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import LampRow from "./LampRow.vue";
import { groupByRoom } from "./rooms.ts";

const f1 = useF1();
const lamps = f1.subscribe({ type: light }, ["outputs.on", "outputs.brightness", "outputs.error"]);
const rooms = computed(() => groupByRoom(Object.values(lamps.data)));

/** The lamps stay on the page without a connection, so it must say that nothing updates them. */
const problem = computed(() => {
  if (f1.connection === "connected") return undefined;
  if (f1.connection === "closed") return "Framework1 has closed the connection to this page. Reload the page to see the current values.";
  return "No connection to Framework1. The values may be outdated. Trying to connect again …";
});

/** So that the page does not say that there are no lamps before it knows. */
const isLoaded = ref(false);
lamps.ready.then(() => (isLoaded.value = true));
</script>

<template>
  <main>
    <h1>Lamps</h1>
    <p v-if="problem" class="warning" role="status">{{ problem }}</p>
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
  </main>
</template>
