<script setup lang="ts">
/** The players and what each of them plays, and the audio files that have been uploaded. */
import { ref } from "vue";
import { durationText, sizeText } from "@f1/sdk";
import { ConfigurationEditor, Icon, IconButton, ProgressText, SwitchControl } from "@f1/sdk/vue";
import AudioSourceControl from "./AudioSourceControl.vue";
import { settingsId } from "../types/index.ts";
import InstanceRow from "./InstanceRow.vue";
import RemoveWindow from "./RemoveWindow.vue";
import { useListening } from "./use-listening.ts";
import { freeName, problemOf, type AudioOnPage } from "./use-audio.ts";

const { audio, run } = defineProps<{ audio: AudioOnPage; /** Does something, and shows why when it fails. */ run: (what: () => Promise<unknown>) => void }>();
const { players, files, canChange, hasDecoder } = audio;
const { listeningTo, listen, stopListening } = useListening();
const removing = ref<{ readonly name: string; readonly effect: string; readonly remove: () => Promise<unknown> }>();
const uploading = ref<{ name: string; doing: string }>();
const uploadProblem = ref<string>();

async function upload(event: Event) {
  const field = event.target as HTMLInputElement;
  const file = field.files?.[0];
  if (!file) return;
  uploadProblem.value = undefined;
  uploading.value = { name: file.name, doing: "Sending" };
  try {
    await audio.upload(file, () => (uploading.value = { name: file.name, doing: "Processing" }));
  } catch (error) {
    uploadProblem.value = problemOf(error);
  }
  uploading.value = undefined;
  // The same file can then be chosen again.
  field.value = "";
}
</script>

<template>
  <div class="both">
    <p v-if="!hasDecoder" class="notice">ffmpeg is not installed on the computer that Framework1 runs on. Without it, only WAV files up to 50 MB are played, and no internet radio.</p>
    <section class="card" aria-label="Players">
      <h2 class="card-heading"><span>Players</span><button v-if="canChange" type="button" class="with-icon" @click="run(() => audio.makePlayer(freeName('Player', players)))"><Icon name="add" />New player</button></h2>
      <p class="intro">A player plays a file, or the URL of a radio station. In a flow, link an event to “Play”, and “Audio” to a browser or a speaker group. “Play” here does the same as in a flow, and is heard where the player is linked to.</p>
      <InstanceRow v-for="player in players" :key="player.id" :name="player.name" :can-change="canChange" :activity="player.isPlaying ? 'Playing' : player.isWaiting ? 'Waiting for a link to something that plays it' : undefined" :problems="player.problems" @rename="(name) => run(() => audio.call(player.id, 'rename', { name }))" @remove="removing = { name: player.name, remove: () => audio.call(player.id, 'remove'), effect: 'Flows that use it then play nothing at that place.' }">
        <div class="fields">
          <div class="wide"><span>Source</span><AudioSourceControl label="Source" :model-value="player.source" @update:model-value="(source) => run(() => audio.set(player.id, 'source', source))" /></div>
          <label>Repeat<SwitchControl label="Repeat" :model-value="player.isRepeated" @update:model-value="(isRepeated: boolean) => run(() => audio.set(player.id, 'isRepeated', isRepeated))" /></label>
        </div>
        <div class="buttons">
          <button type="button" class="with-icon" :disabled="!player.source" @click="run(() => audio.call(player.id, 'play'))">Play</button>
          <button type="button" @click="run(() => audio.call(player.id, 'stop'))">Stop</button>
          <button v-if="listeningTo === player.id" type="button" @click="stopListening">Stop listening</button>
          <button v-else type="button" title="Plays it once, only here" :disabled="!player.source" @click="run(() => listen(player.id))">Listen in this browser</button>
        </div>
      </InstanceRow>
      <p v-if="players.length === 0" class="empty">There are none yet.</p>
    </section>
    <section class="card" aria-label="Sounds">
      <h2 class="card-heading">
        <span>Sounds</span>
        <label v-if="canChange" class="upload" :class="{ disabled: uploading }"><input type="file" accept="audio/*,.wav,.mp3,.flac,.ogg,.oga,.opus,.m4a,.aac,.webm" aria-label="Upload a file" :disabled="uploading !== undefined" @change="upload" /><span>Upload a file …</span></label>
      </h2>
      <p class="intro">WAV, MP3, FLAC, Ogg, Opus, M4A, AAC and WebM, up to 50 MB each. They are in every backup, so put large files in the music folder instead.</p>
      <p v-if="uploading" class="empty"><ProgressText :text="uploading.doing" /> {{ uploading.name }}</p>
      <p v-if="uploadProblem" class="empty" role="alert">{{ uploadProblem }}</p>
      <ul v-if="files.length > 0">
        <li v-for="file in files" :key="file.source" :aria-label="file.name">
          <input aria-label="Name" maxlength="80" :value="file.name" :disabled="!canChange" @change="run(() => audio.renameFile(file.source, ($event.target as HTMLInputElement).value))" />
          <span class="facts">{{ [file.seconds === null ? undefined : durationText(file.seconds * 1000), file.format.toUpperCase(), sizeText(file.bytes)].filter(Boolean).join(", ") }}</span>
          <IconButton v-if="canChange" icon="remove" :label="`Remove ${file.name}`" title="Remove" is-danger @click="removing = { name: file.name, remove: () => audio.removeFile(file.source), effect: 'Players that use it then play nothing until another file is chosen.' }" />
        </li>
      </ul>
      <p v-else-if="!uploading" class="empty">There are none yet.</p>
    </section>
    <section class="card music" aria-label="Music">
      <h2>Music</h2>
      <ConfigurationEditor :object="settingsId" />
    </section>
    <RemoveWindow v-if="removing" :name="removing.name" :carry-out="removing.remove" @close="removing = undefined">{{ removing.effect }}</RemoveWindow>
  </div>
</template>

<style scoped src="./parts.css"></style>
<style scoped>
.both {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr);
}

.notice {
  margin: 0;
}

.fields,
.buttons {
  align-items: start;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 3);
}

.fields label,
.fields .wide {
  color: var(--f1-quiet);
  display: grid;
  flex: 0 1 auto;
  font-size: var(--f1-text-small);
  gap: var(--f1-step);
  justify-items: start;
  min-width: 0;
}

.fields .wide {
  flex: 1 1 20rem;
  justify-items: stretch;
}

.music {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 4);
}

.music h2 {
  margin: 0;
}

.upload {
  font-size: var(--f1-text-normal);
  font-weight: 400;
  position: relative;
}

.upload input {
  cursor: pointer;
  inset: 0;
  opacity: 0;
  position: absolute;
}

.upload span {
  align-items: center;
  background: var(--f1-raised);
  border-radius: var(--f1-radius);
  display: inline-flex;
  min-height: var(--f1-control);
  padding: 0 calc(var(--f1-step) * 3);
}

.upload:focus-within span {
  outline: 2px solid var(--f1-accent);
}

.upload.disabled {
  opacity: 0.5;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
}

li > input {
  flex: 0 1 20rem;
  min-width: 8rem;
}

.facts {
  color: var(--f1-quiet);
  flex: 1;
  font-size: var(--f1-text-small);
}
</style>
