<script setup lang="ts">
/** One notification, in a popup or in the window of the bell. */
import { momentText } from "@f1/sdk";
import { SeveritySign, type ShownNotification } from "@f1/sdk/vue";

defineProps<{ notification: ShownNotification; refusal?: string }>();
defineEmits<{ close: []; followed: [] }>();
</script>

<template>
  <article class="notification" :data-severity="notification.severity.value" :style="{ '--severity': `var(${notification.severity.colour})` }">
    <span class="sign"><SeveritySign :severity="notification.severity.value" :label="notification.severity.name" /></span>
    <div class="what">
      <a v-if="notification.leadsTo" :href="notification.leadsTo" class="title" @click="$emit('followed')">{{ notification.title }}</a>
      <strong v-else class="title">{{ notification.title }}</strong>
      <p v-if="notification.text" class="text">{{ notification.text }}</p>
      <p v-if="notification.endedAt" class="text">Ended {{ momentText(notification.endedAt) }}</p>
      <small>{{ notification.sourceName }}, {{ momentText(notification.startedAt) }}</small>
      <p v-if="refusal" class="refusal" role="alert">{{ refusal }}</p>
    </div>
    <button type="button" @click="$emit('close')">{{ notification.severity.mustBeAcknowledged ? "Acknowledge" : "Close" }}</button>
  </article>
</template>

<style scoped>
.notification {
  align-items: start;
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-left: 5px solid var(--severity);
  border-radius: var(--f1-card-radius);
  color: var(--f1-text);
  display: flex;
  font-size: var(--f1-text-normal);
  gap: calc(var(--f1-step) * 2.5);
  padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3);
}

.sign {
  font-size: var(--f1-text-large);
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
  margin: calc(var(--f1-step) * 0.5) 0;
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
