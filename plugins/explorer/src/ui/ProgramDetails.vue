<script setup lang="ts">
/**
 * The selected program in Programs, in the right panel: what it is, whether it is running, what it subscribes to and what it has asked
 * for, with the time of the last time. A button shows the objects that it owns in Objects. Nothing here can be changed.
 */
import type { Program } from "./programs.ts";

const { program } = defineProps<{ program: Program }>();
const emit = defineEmits<{ owned: [name: string] }>();

/** The time of day, for a request. */
const timeOf = (ts: number) => new Date(ts).toLocaleTimeString();
</script>

<template>
  <article class="program">
    <header>
      <h2>{{ program.name }}</h2>
      <code>{{ program.id }}</code>
    </header>
    <p>
      <span class="label">Type</span> {{ program.type }}
      <span class="label">Status</span>
      {{ program.isMissing ? "should be running, but is not" : program.isDisabled ? "disabled" : program.isConnected ? "connected" : "not connected" }}
    </p>
    <section v-for="error in program.errors" :key="error" aria-label="Errors" class="errors">
      <p>{{ error }}</p>
    </section>
    <p>
      <button type="button" class="quiet" @click="emit('owned', program.id.slice('client/'.length))">
        Show the {{ program.ownedCount }} objects it owns in Objects
      </button>
    </p>
    <section aria-label="Subscriptions">
      <h3>Subscriptions</h3>
      <p v-if="program.subscriptions.length === 0" class="none">None</p>
      <ul v-else>
        <li v-for="address in program.subscriptions" :key="address"><code>{{ address }}</code></li>
      </ul>
    </section>
    <section aria-label="Requests">
      <h3>Asked for</h3>
      <p v-if="program.requests.length === 0" class="none">Nothing yet</p>
      <ul v-else>
        <li v-for="request in program.requests" :key="request.address">
          <code>{{ request.address }}</code> <span class="none">{{ timeOf(request.ts) }}</span>
        </li>
      </ul>
    </section>
  </article>
</template>

<style scoped>
.program {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  overflow-wrap: anywhere;
  padding: 0.75rem 1rem;
}

h2 {
  color: var(--f1-text);
  font-size: 1.15rem;
  margin: 0;
}

h3 {
  color: var(--f1-quiet);
  font-size: 0.85rem;
  font-weight: 600;
  margin: 0 0 0.35rem;
}

p,
ul {
  margin: 0;
}

ul {
  list-style: none;
  max-height: 16rem;
  overflow: auto;
  padding: 0;
}

.label,
.none {
  color: var(--f1-quiet);
}

.errors p {
  color: var(--f1-bad);
}
</style>
