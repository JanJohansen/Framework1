<script setup lang="ts">
/** Each plugin that fails, in the footer, so that it is seen from every page. It leads to Admin. */
import { SeveritySign, StatusTemplate, useCanOpenView } from "@f1/sdk/vue";
import { useAdministration } from "./use-administration.ts";

const { failing, isLoaded } = useAdministration();
const canOpenAdmin = useCanOpenView("admin");
</script>

<template>
  <StatusTemplate v-if="canOpenAdmin" :is-problem="isLoaded && failing.length > 0">
    <template v-if="isLoaded && failing.length > 0">
      <a v-for="plugin in failing" :key="plugin.id" class="failing" href="#/admin" :title="plugin.problems.join('\n')"><SeveritySign severity="alarm" /><span>{{ plugin.title }}</span> <span class="why">{{ plugin.problems[0] }}</span></a>
    </template>
  </StatusTemplate>
</template>

<style scoped>
.failing {
  align-items: center;
  background: color-mix(in oklab, var(--f1-bad) 24%, var(--f1-frame));
  border-radius: var(--f1-radius);
  color: var(--f1-bad);
  display: inline-flex;
  font-weight: 600;
  gap: calc(var(--f1-step) * 1.5);
  max-width: min(28rem, 60vw);
  padding: var(--f1-step) calc(var(--f1-step) * 3);
  text-decoration: none;
}

.failing + .failing {
  margin-left: calc(var(--f1-step) * 2);
}

.why {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 700px) {
  .why {
    display: none;
  }
}
</style>
