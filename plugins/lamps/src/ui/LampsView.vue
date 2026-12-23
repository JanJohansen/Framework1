<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { light } from "@f1/sdk";
import { useF1, ViewTemplate } from "@f1/sdk/vue";
import LampRow from "./LampRow.vue";
import { isOn, lampParts, type Lamp } from "./lamp.ts";
import { groupByRoom, type Room } from "./rooms.ts";

const f1 = useF1();
const lamps = f1.subscribe({ type: light }, lampParts);
const all = computed(() => Object.values(lamps.data));
const rooms = computed(() => groupByRoom(all.value));

/** So that the view does not say that there are no lamps before it knows. */
const isLoaded = ref(false);
lamps.ready.then(() => (isLoaded.value = true));

/** What the user has selected, as it was then. All rooms are shown without it. */
const chosen = shallowRef<Room<Lamp>>();
/** A room that has lost its last lamp cannot be shown any more. */
const room = computed(() => chosen.value && rooms.value.find((other) => other.room === chosen.value!.room));
const hidesOff = ref(false);
const shown = computed(() =>
  (room.value ? [room.value] : rooms.value)
    .map(({ room, objects }) => ({ room, objects: hidesOff.value ? objects.filter(isOn) : objects }))
    .filter(({ objects }) => objects.length > 0),
);

const nameOfRoom = (room: Room<Lamp> | undefined) => (room ? (room.room ?? "No room") : "All rooms");
const choices = computed(() => [{ room: undefined, lamps: all.value }, ...rooms.value.map((room) => ({ room, lamps: room.objects }))]);
</script>

<template>
  <ViewTemplate title="Lamps" left-title="Rooms">
    <template v-if="rooms.length > 0" #left>
      <ul>
        <li v-for="{ room: choice, lamps: inRoom } in choices" :key="nameOfRoom(choice)">
          <button type="button" class="quiet room" :aria-pressed="choice?.room === room?.room && !choice === !room" @click="chosen = choice">
            {{ nameOfRoom(choice) }} <small>{{ inRoom.filter(isOn).length }} on</small>
          </button>
        </li>
      </ul>
    </template>
    <template v-if="rooms.length > 0" #toolbar>
      <select v-model="hidesOff" aria-label="Which lamps">
        <option :value="false">All lamps</option>
        <option :value="true">Only those that are on</option>
      </select>
    </template>
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="rooms.length === 0">There are no lamps.</p>
    <p v-else-if="shown.length === 0">No lamps are on.</p>
    <template v-else>
      <section v-for="{ room: name, objects } in shown" :key="name ?? ''">
        <h2>{{ name ?? "No room" }}</h2>
        <ul>
          <LampRow v-for="lamp in objects" :key="lamp.id" :lamp="lamp" />
        </ul>
      </section>
    </template>
    <template v-if="rooms.length > 0" #footer>{{ nameOfRoom(room) }}</template>
  </ViewTemplate>
</template>

<style scoped>
p {
  margin: 0;
}

section + section {
  margin-top: 1.25rem;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.room {
  align-items: center;
  display: flex;
  gap: var(--f1-space);
  justify-content: space-between;
  text-align: left;
  width: 100%;
}

.room small {
  color: var(--f1-quiet);
  flex: none;
}

.room[aria-pressed="true"] {
  background: var(--f1-selected);
}
</style>
