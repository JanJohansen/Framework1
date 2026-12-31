<script setup lang="ts">
/** The button that is held to speak into the microphone of this browser, and what is wrong with it. */
import { computed } from "vue";
import PushToTalkButton from "./PushToTalkButton.vue";
import { beginTalking, browserAudio, browserState, endTalking, hasMicrophone } from "./browser-audio.ts";

/** Whether it is this button that is held, and not that of a router. */
const isMine = computed(() => browserAudio.router === undefined);
</script>

<template>
  <div class="talk">
    <p v-if="browserState === 'other-tab'">Another tab of this browser has the audio. It comes here when that one is closed.</p>
    <PushToTalkButton v-else-if="hasMicrophone" :is-opening="isMine && browserAudio.isOpening" :is-talking="isMine && browserAudio.isTalking" :loudness="browserAudio.loudness" @begin="beginTalking()" @end="endTalking" />
    <span v-if="browserAudio.isPlaying" role="status">Playing</span>
    <p v-if="isMine && browserAudio.problem" role="alert">{{ browserAudio.problem }}</p>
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
