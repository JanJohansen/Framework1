<script setup lang="ts">
/** The instances of global push to talk, each with its button. */
import { ref } from "vue";
import { Icon } from "@f1/sdk/vue";
import InstanceRow from "./InstanceRow.vue";
import RemoveWindow from "./RemoveWindow.vue";
import RouterTalk from "./RouterTalk.vue";
import { freeName, type AudioOnPage, type ShownRouter } from "./use-audio.ts";

const { audio, run } = defineProps<{ audio: AudioOnPage; /** Does something, and shows why when it fails. */ run: (what: () => Promise<unknown>) => void }>();
const { routers, canChange } = audio;
const removing = ref<ShownRouter>();
</script>

<template>
  <section class="card" aria-label="Global push to talk">
    <h2 class="card-heading"><span>Global push to talk</span><button v-if="canChange" type="button" class="with-icon" @click="run(() => audio.makeGlobalPushToTalk(freeName('Push to talk', routers)))"><Icon name="add" />New push to talk</button></h2>
    <p class="intro">One button for all browsers. Put it on a dashboard, and link “Microphone” to a speech to text in a flow, and the answer to “Reply”. The reply is played in the browser that talked last.</p>
    <InstanceRow v-for="router in routers" :key="router.id" :name="router.name" :can-change="canChange" :problems="router.problems" @rename="(name) => run(() => audio.call(router.id, 'rename', { name }))" @remove="removing = router">
      <RouterTalk :id="router.id" />
    </InstanceRow>
    <p v-if="routers.length === 0" class="empty">There are none yet.</p>
    <RemoveWindow v-if="removing" :name="removing.name" :carry-out="() => audio.call(removing!.id, 'remove')" @close="removing = undefined">Flows and dashboards that use it then do nothing at that place.</RemoveWindow>
  </section>
</template>

<style scoped src="./parts.css"></style>
