<script setup lang="ts">
/**
 * The button at the far right of the top bar that lets the page fill the whole screen, without the menus of the browser, and brings them back. It is not there when the
 * browser cannot do it, such as on an iPhone. The browser only allows it when somebody presses something, and ends it when the page is loaded again.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

const isPossible = document.fullscreenEnabled === true;
const isHidden = ref(false);
const title = computed(() => (isHidden.value ? "Show the menus of the browser" : "Hide the menus of the browser"));

/** The user can also end it without the button, such as with Escape or by swiping. */
const follow = () => (isHidden.value = document.fullscreenElement !== null);
onMounted(() => {
  follow();
  document.addEventListener("fullscreenchange", follow);
});
onBeforeUnmount(() => document.removeEventListener("fullscreenchange", follow));

async function change() {
  try {
    // The whole page and not a part of it, so that windows and dialogs are still seen.
    await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: "hide" }));
  } catch {
    // The browser has refused, and everything is as it was.
  }
}
</script>

<template>
  <button v-if="isPossible" type="button" class="quiet" :title="title" :aria-label="title" @click="change">
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path v-if="isHidden" d="M10 4v6H4M10 10 4 4M14 20v-6h6M14 14l6 6" />
      <path v-else d="M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6" />
    </svg>
  </button>
</template>

<style scoped>
/* As the other icons in the top bar. */
button {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  justify-content: center;
  min-width: max(2.2rem, var(--f1-control));
  padding: 0;
}

button:hover {
  color: var(--f1-text);
}
</style>
