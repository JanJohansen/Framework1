<script setup lang="ts">
/**
 * Is always on the page, and is therefore what makes this browser a camera for as long as the user has turned that on. The icon in the top bar is only there then, and says whether somebody looks.
 */
import { Icon, SwitchControl, ToolTemplate } from "@f1/sdk/vue";
import { browserCamera, cameraChoice, cameraState, keepBrowserCamera } from "./browser-camera.ts";

keepBrowserCamera();
</script>

<template>
  <ToolTemplate v-if="cameraState === 'here' || cameraState === 'other-tab'" title="Camera of this browser">
    <template #icon><span class="sign" :class="{ watched: browserCamera.isWatched }"><Icon name="camera" /></span></template>
    <template #default>
      <div class="camera">
        <p role="status">{{ browserCamera.isWatched ? "Somebody looks right now." : cameraState === "other-tab" ? "Another tab of this browser has the camera." : "Nobody looks, so the camera is off." }}</p>
        <SwitchControl v-model="cameraChoice.isOn" label="Use this browser as a camera" />
      </div>
    </template>
  </ToolTemplate>
</template>

<style scoped>
.sign {
  display: inline-flex;
}

.watched {
  color: var(--f1-bad);
}

.camera {
  display: grid;
  gap: calc(var(--f1-step) * 2);
}

p {
  margin: 0;
}
</style>
