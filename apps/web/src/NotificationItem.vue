<script setup lang="ts">
/** One notification, in a popup or in the window of the bell. */
import { momentText } from "@f1/sdk";
import type { ShownNotification } from "./use-notifications.ts";

defineProps<{ notification: ShownNotification; refusal?: string }>();
defineEmits<{ close: []; followed: [] }>();
</script>

<template>
  <article class="notification" :data-level="notification.level.value" :style="{ '--level': `var(${notification.level.colour})` }">
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" :aria-label="notification.level.name"><path :d="notification.level.icon" /></svg>
    <div class="what">
      <a v-if="notification.leadsTo" :href="notification.leadsTo" class="title" @click="$emit('followed')">{{ notification.title }}</a>
      <strong v-else class="title">{{ notification.title }}</strong>
      <p v-if="notification.text" class="text">{{ notification.text }}</p>
      <p v-if="notification.endedAt" class="text">Over since {{ momentText(notification.endedAt) }}</p>
      <small>{{ notification.sourceName }}, {{ momentText(notification.startedAt) }}</small>
      <p v-if="refusal" class="refusal" role="alert">{{ refusal }}</p>
    </div>
    <button type="button" @click="$emit('close')">{{ notification.level.mustBeAcknowledged ? "Acknowledge" : "Close" }}</button>
  </article>
</template>

<style scoped>
.notification {
  align-items: start;
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-left: 5px solid var(--level);
  border-radius: 0.6rem;
  color: var(--f1-text);
  display: flex;
  font-size: 0.9rem;
  gap: 0.6rem;
  padding: 0.6rem 0.7rem;
}

svg {
  color: var(--level);
  flex: none;
}

.what {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.title {
  color: var(--f1-text);
  font-weight: 600;
}

.text,
.refusal {
  margin: 0.15rem 0;
  max-height: 9rem;
  overflow: auto;
  white-space: pre-line;
}

.refusal {
  color: var(--f1-bad);
}

small {
  display: block;
  color: var(--f1-quiet);
}

button {
  flex: none;
}
</style>
