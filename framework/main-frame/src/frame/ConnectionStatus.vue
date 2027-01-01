<script setup lang="ts">
/** Tells whether the values on the page are current, and what the user can do if they will not be again. */
import { appFrom } from "@f1/sdk";
import { ProgressText, useF1 } from "@f1/sdk/vue";

const f1 = useF1();
const app = appFrom(f1);
const reload = () => location.reload();
</script>

<template>
  <span class="connection" :class="{ lost: f1.connection !== 'connected' }">
    <span role="status">
      <template v-if="f1.connection === 'connected'">Connected</template>
      <template v-else-if="f1.connection === 'closed'">{{ app.title }} has closed the connection. The values may be outdated.</template>
      <template v-else>No connection. <ProgressText text="Reconnecting" /> The values may be outdated.</template>
    </span>
    <button v-if="f1.connection === 'closed'" type="button" @click="reload">Reload the page</button>
  </span>
</template>

<style scoped>
.connection {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 1.5);
}

.connection::before {
  background: var(--f1-good);
  border-radius: 50%;
  content: "";
  flex: none;
  height: 0.5rem;
  width: 0.5rem;
}

.lost {
  color: var(--f1-bad);
}

.lost::before {
  background: var(--f1-bad);
}

button {
  background: none;
  border: none;
  color: inherit;
  cursor: pointer;
  font: inherit;
  padding: 0 var(--f1-step);
  text-decoration: underline;
}
</style>
