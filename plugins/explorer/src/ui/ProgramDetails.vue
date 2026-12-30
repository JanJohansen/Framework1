<script setup lang="ts">
/**
 * The selected program in Programs, in the right panel: what it is, whether it is running, what it subscribes to and what it has asked
 * for, with the time of the last time. A button shows the objects that it owns in Objects. Nothing here can be changed.
 */
import { clockText } from "@f1/sdk";
import { ProblemText } from "@f1/sdk/vue";
import { nameOf, stateTextOf, type Program } from "./programs.ts";

const { program } = defineProps<{ program: Program }>();
const emit = defineEmits<{ owned: [name: string] }>();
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
      {{ stateTextOf(program) }}
    </p>
    <section v-if="program.errors.length > 0" aria-label="Errors"><ProblemText :text="program.errors" /></section>
    <p>
      <button type="button" class="quiet" @click="emit('owned', nameOf(program.id))">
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
          <code>{{ request.address }}</code> <span class="none">{{ clockText(request.ts) }}</span>
        </li>
      </ul>
    </section>
  </article>
</template>

<style scoped>
.program {
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 3.5);
  overflow-wrap: anywhere;
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

h2 {
  color: var(--f1-text);
  font-size: var(--f1-text-large);
  margin: 0;
}

h3 {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  font-weight: 600;
  margin: 0 0 calc(var(--f1-step) * 1.5);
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

</style>
