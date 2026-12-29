<script setup lang="ts">
/** Plays the story. It is no part of the design, and so looks like nothing else. */
import { at, clock, end, goTo, isAtEnd, isHeld, isPlaying, restart, speed, step } from "./player.ts";
</script>

<template>
  <footer data-own-look>
    <b>Prototype</b>
    <button type="button" :disabled="isAtEnd" @click="isPlaying = !isPlaying">{{ isPlaying ? "Pause" : "Play" }}</button>
    <button type="button" :disabled="isHeld || isAtEnd" @click="step">Step</button>
    <button type="button" @click="restart">Start again</button>
    <input type="range" min="0" :max="end" step="0.1" :value="at" aria-label="Where in the story" @input="isPlaying = false; goTo(Number(($event.target as HTMLInputElement).value))" />
    <span>{{ clock(at) }}</span>
    <label>Speed <select v-model.number="speed"><option v-for="value in [1, 2, 4, 8]" :key="value" :value="value">{{ value }}×</option></select></label>
    <span class="held" role="status">{{ isHeld ? "The story waits for your answer" : isAtEnd ? "The story is over" : "" }}</span>
  </footer>
</template>

<style scoped>
footer { align-items: center; background: #f5e663; color: #1c1900; display: flex; flex-wrap: wrap; font-size: 0.85rem; gap: 0.3rem 0.8rem; padding: 0.35rem 0.8rem; }
button, select { background: #1c1900; border: 0; border-radius: 0.3rem; color: #f5e663; cursor: pointer; font: inherit; padding: 0.3rem 0.7rem; }
button:disabled { opacity: 0.4; }
input { accent-color: #1c1900; flex: 1; min-width: 6rem; }
.held { font-weight: 650; min-width: 13.5rem; }
</style>
