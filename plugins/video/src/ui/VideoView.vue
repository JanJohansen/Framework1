<script setup lang="ts">
/** The view of the plugin: whether this browser is a camera, and the picture of each browser that is one. */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ChoiceControl, SwitchControl, useF1, VideoPicture, ViewTemplate } from "@f1/sdk/vue";
import { videoBrowser } from "../types/index.ts";
import { browserCamera, cameraChoice, cameraState } from "./browser-camera.ts";
import { cameras } from "./camera.ts";

const f1 = useF1();
const browsers = f1.subscribe({ type: videoBrowser });
const isLoaded = ref(false);
browsers.ready.then(() => (isLoaded.value = true), () => {});
const shown = computed(() => Object.entries(browsers.data).filter(([, { online }]) => online).map(([id, { name }]) => ({ id, name: name ?? id })).sort((one, other) => one.name.localeCompare(other.name)));

const found = ref<{ id: string; name: string }[]>([]);
const look = async () => void (found.value = await cameras());
/** Their names are known only after the camera has been used, and they can come and go. */
watch(() => browserCamera.isWatched, look);
onMounted(() => {
  void look();
  navigator.mediaDevices?.addEventListener("devicechange", look);
});
onBeforeUnmount(() => navigator.mediaDevices?.removeEventListener("devicechange", look));
const choices = computed(() => [{ value: "", name: "Any" }, ...found.value.map(({ id, name }) => ({ value: id, name }))]);
</script>

<template>
  <ViewTemplate title="Video">
    <div class="video">
      <section class="card" aria-label="This browser">
        <header><h2>This browser</h2><SwitchControl v-model="cameraChoice.isOn" label="Use this browser as a camera" :disabled="cameraState === 'impossible'" /></header>
        <p class="quiet-text">While this is on and the page is open, others who use F1 can see what the camera of this browser sees. The camera is on only while somebody looks, and the sign at the top is then red.</p>
        <p v-if="cameraState === 'impossible'" role="alert">A browser gives its camera only to a page with HTTPS, or on the computer that F1 runs on.</p>
        <p v-else-if="cameraState === 'other-tab'" class="quiet-text">Another tab of this browser has the camera. It comes here when that one is closed.</p>
        <label v-if="cameraState !== 'impossible' && found.length > 1">Camera <ChoiceControl label="Camera" :choices="choices" :model-value="cameraChoice.device ?? ''" @update:model-value="(id: unknown) => (cameraChoice = { ...cameraChoice, device: String(id) || undefined })" /></label>
        <p v-if="browserCamera.problem" role="alert">{{ browserCamera.problem }}</p>
      </section>
      <p v-if="isLoaded && shown.length === 0" class="quiet-text">No browser is a camera right now. The video of other objects, such as a camera at the door, is seen in the Explorer, on dashboards, and in flows with the block Video.</p>
      <section v-for="{ id, name } in shown" :key="id" class="card" :aria-label="name">
        <h2>{{ name }}</h2>
        <div class="picture"><VideoPicture :address="`${id}:outputs.video`" :label="name" /></div>
      </section>
    </div>
  </ViewTemplate>
</template>

<style scoped>
.video {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr);
  max-width: 50rem;
}

section {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 4);
}

header {
  --f1-switch-text: none;
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 3);
  justify-content: space-between;
}

label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
}

.picture {
  aspect-ratio: 16 / 9;
}

h2,
p {
  margin: 0;
}

.quiet-text {
  color: var(--f1-quiet);
}
</style>
