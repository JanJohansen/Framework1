<script setup lang="ts">
/** What this browser is to flows: a microphone and a speaker. */
import BrowserTalk from "./BrowserTalk.vue";
import { browserName, hasMicrophone } from "./browser-audio.ts";
</script>

<template>
  <section class="card" aria-label="This browser">
    <h2>{{ browserName }}</h2>
    <p class="quiet-text">Flows can use this browser while the page is open: what they play is heard here, and what you say while you hold the button goes to them. It never records otherwise. An announcement lowers the volume of music, and an alarm mutes both.</p>
    <p class="quiet-text">A browser plays nothing until somebody has clicked on the page once after it was loaded.</p>
    <p v-if="!hasMicrophone" role="alert">This browser only plays. It gives its microphone only to a page that was opened with HTTPS, or on the computer that F1 runs on.</p>
    <p v-else class="quiet-text">The browser asks for the microphone the first time. While a flow is linked to it, the button is also behind the microphone at the top of the page.</p>
    <BrowserTalk />
  </section>
</template>

<style scoped>
section {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  max-width: 50rem;
  padding: calc(var(--f1-step) * 4);
}

h2,
p {
  margin: 0;
}

.quiet-text {
  color: var(--f1-quiet);
}
</style>
