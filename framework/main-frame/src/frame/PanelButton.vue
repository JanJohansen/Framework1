<script setup lang="ts">
/** Shows and hides a panel. The drawing shows on which side it is, and whether it is open. At the edge of the panel, it is a narrow handle with an arrow instead. It lights up for a few seconds each time that `news` has grown. */
import { computed, ref, watch } from "vue";
import { Icon } from "@f1/sdk/vue";
import type { Side } from "./panels.ts";

const { side, news = 0 } = defineProps<{ side: Side; isAtEdge?: boolean; /** How often there has been something new in the panel. */ news?: number }>();
const isOpen = defineModel<boolean>({ required: true });
const label = computed(() => `${isOpen.value ? "Hide" : "Show"} the ${side} panel`);
const isLit = ref(false);
watch(() => news, () => (isLit.value = true));
// What is new is seen now.
watch(isOpen, (open) => open && (isLit.value = false));
/** One of two that look the same, so that the animation begins again when there is something new meanwhile. */
const litClass = computed(() => (isLit.value ? `lit-${news % 2}` : undefined));
</script>

<template>
  <button type="button" class="quiet" :class="[isAtEdge ? ['handle', side] : 'panel-button', litClass]" :aria-label="label" :title="label" @click="isOpen = !isOpen" @animationend="isLit = false">
    <span v-if="isAtEdge" class="arrow"><Icon :name="isOpen === (side === 'left') ? 'back' : 'forward'" /></span>
    <svg v-else viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
      <rect :x="side === 'left' ? 1.5 : 10" y="2.5" width="4.5" height="11" :fill="isOpen ? 'currentColor' : 'none'" />
    </svg>
  </button>
</template>

<style scoped>
.panel-button {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex: none;
  justify-content: center;
  min-width: max(2rem, var(--f1-control));
  padding: 0;
}

.panel-button:hover {
  color: var(--f1-text);
}

/* Narrow enough to be in the space around the content, and high enough to be hit. */
.handle {
  align-items: center;
  background: var(--f1-raised);
  color: var(--f1-quiet);
  display: flex;
  height: calc(var(--f1-step) * 14);
  justify-content: center;
  /* What it is in has no width of its own. */
  max-width: none;
  min-width: 0;
  /* The icon is a little wider, and would give the page a scroll bar at the right. */
  overflow: hidden;
  padding: 0;
  position: absolute;
  translate: 0 -50%;
  width: calc(var(--f1-step) * 4);
}

.handle.left {
  border-radius: 0 var(--f1-radius) var(--f1-radius) 0;
  left: 0;
}

.handle.right {
  border-radius: var(--f1-radius) 0 0 var(--f1-radius);
  right: 0;
}

.handle:hover:enabled {
  background: var(--f1-accent);
  color: var(--f1-on-accent);
}

/* It fades and does not blink, so it is the same for those who want less motion. */
.lit-0 {
  animation: lit-0 4s ease-in;
}

.lit-1 {
  animation: lit-1 4s ease-in;
}

@keyframes lit-0 {
  0%,
  60% {
    background: var(--f1-accent);
    color: var(--f1-on-accent);
  }
}

@keyframes lit-1 {
  0%,
  60% {
    background: var(--f1-accent);
    color: var(--f1-on-accent);
  }
}

.arrow {
  flex: none;
}
</style>
