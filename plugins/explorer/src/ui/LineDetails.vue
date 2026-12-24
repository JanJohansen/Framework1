<script setup lang="ts">
/**
 * The right panel for a line of Architecture: the objects behind it, with the ports that are used. For values the owner sends them to
 * the user, and for asks the user asks the owner, so the sentence says which way it goes.
 */
import type { ArchitectureLine } from "./architecture.ts";

const { line, ownerName, userName } = defineProps<{ line: ArchitectureLine; ownerName: string; userName: string }>();

/** The time of day, such as 14:03:22, for when a part was last asked for. */
function timeOf(time: number): string {
  return new Date(time).toLocaleTimeString();
}
</script>

<template>
  <section class="line-details">
    <p v-if="line.type === 'values'">{{ ownerName }} sends these values to {{ userName }}, which subscribes to them.</p>
    <p v-else>{{ userName }} asks {{ ownerName }} for these, and has used them.</p>
    <ul>
      <li v-for="part in line.parts" :key="`${part.objectId} ${part.port}`">
        <code>{{ part.objectId }}</code> <span class="port">{{ part.port }}</span>
        <span v-if="part.lastUsedAt !== undefined" class="port"> · last asked at {{ timeOf(part.lastUsedAt) }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.line-details {
  padding: 0.75rem 1rem;
}

p {
  margin: 0 0 0.5rem;
}

ul {
  margin: 0;
  padding-left: 1.1rem;
}

.port {
  color: var(--f1-quiet);
}
</style>
