<script setup lang="ts">
/** The speaker groups: which browsers are in each, and what is played in them. */
import { ref } from "vue";
import { ConfigurationEditor, Icon } from "@f1/sdk/vue";
import GroupMembers from "./GroupMembers.vue";
import InstanceRow from "./InstanceRow.vue";
import RemoveWindow from "./RemoveWindow.vue";
import { settingsId } from "../types/index.ts";
import { freeName, type AudioOnPage, type ShownGroup } from "./use-audio.ts";

const { audio, run } = defineProps<{ audio: AudioOnPage; /** Does something, and shows why when it fails. */ run: (what: () => Promise<unknown>) => void }>();
const { groups, browsers, canChange } = audio;
const removing = ref<ShownGroup>();
</script>

<template>
  <div class="both">
    <section class="card" aria-label="Speaker groups">
      <h2 class="card-heading"><span>Speaker groups</span><button v-if="canChange" type="button" class="with-icon" @click="run(() => audio.makeSpeakerGroup(freeName('Speaker group', groups)))"><Icon name="add" />New speaker group</button></h2>
      <p class="intro">Link audio to a group in a flow, and all members play it. “Audio” is for music, “Announcement” lowers its volume, and “Alarm” mutes both.</p>
      <template v-for="group in groups" :key="group.id">
        <article v-if="group.hasAll" :aria-label="group.name">
          <h3>{{ group.name }}<span v-if="group.isPlaying" class="activity" role="status">Playing</span></h3>
          <GroupMembers :group="group" :browsers="browsers" :can-change="false" />
          <p v-for="problem in group.problems" :key="problem" role="alert">{{ problem }}</p>
        </article>
        <InstanceRow v-else :name="group.name" :can-change="canChange" :activity="group.isPlaying ? 'Playing' : undefined" :problems="group.problems" @rename="(name) => run(() => audio.call(group.id, 'change', { name }))" @remove="removing = group">
          <GroupMembers :group="group" :browsers="browsers" :can-change="canChange" @change="(members) => run(() => audio.call(group.id, 'change', { members }))" />
        </InstanceRow>
      </template>
      <RemoveWindow v-if="removing" :name="removing.name" :carry-out="() => audio.call(removing!.id, 'remove')" @close="removing = undefined">Flows that are linked to it then play nothing there.</RemoveWindow>
    </section>
    <section class="card settings" aria-label="Settings">
      <h2>Settings</h2>
      <ConfigurationEditor :object="settingsId" />
    </section>
  </div>
</template>

<style scoped src="./parts.css"></style>
<style scoped>
.both {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr);
}

.settings {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 4);
}

.settings h2 {
  margin: 0;
}
</style>
