<script setup lang="ts">
/** The button that is held to speak into the microphone of this browser, and what is wrong with it. */
import { beginTalking, browserSound, browserState, endTalking } from "./browser-sound.ts";
import HoldButton from "./HoldButton.vue";
</script>

<template>
  <div class="talk">
    <p v-if="browserState === 'other-tab'">Another tab of this browser has the sound. It comes here when that one is closed.</p>
    <template v-else>
      <HoldButton :is-opening="browserSound.isOpening" :is-listening="browserSound.isTalking" :loudness="browserSound.loudness" :disabled="browserState !== 'here'" @begin="beginTalking" @end="endTalking" />
      <span v-if="browserSound.isPlaying">A flow is linked to the speaker here</span>
    </template>
    <p v-if="browserSound.problem" role="alert">{{ browserSound.problem }}</p>
  </div>
</template>

<style scoped>
.talk {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
}

p {
  margin: 0;
}

span {
  color: var(--f1-quiet);
}
</style>
