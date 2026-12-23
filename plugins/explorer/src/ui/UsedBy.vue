<script setup lang="ts">
/**
 * "Used by" in the panel of the selected object: each client that subscribes to the object, with the parts of it that the client
 * subscribes to, and each client that has asked it for an input or a call, with the time of the last time. The client of this
 * browser is marked, since this panel is one of its subscriptions. It follows what each client says of itself, which F1 computes
 * only while it is followed, so it ends when the panel is closed. Nothing here can be changed.
 */
import { computed, ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { activityByClient, usersOf } from "./used-by.ts";

const { id, nameOf } = defineProps<{ id: string; nameOf: (clientId: string) => string }>();
const f1 = useF1();
const clients = f1.subscribe({ type: "client@1" }, ["outputs._subscriptions.value", "outputs._requests.value"]);
/** Until then, nobody can be listed, and the panel would say that nobody uses the object. */
const isLoaded = ref(false);
clients.ready.then(() => (isLoaded.value = true));
const users = computed(() => usersOf(id, activityByClient(clients.data), `client/${f1.name}`));

/** The time of day, for a request. */
const timeOf = (ts: number) => new Date(ts).toLocaleTimeString();
</script>

<template>
  <section aria-label="Used by" class="used-by">
    <h3>Used by</h3>
    <p v-if="!isLoaded" class="none">Loading …</p>
    <p v-else-if="users.length === 0" class="none">Nobody uses it right now</p>
    <ul v-else>
      <li v-for="user in users" :key="user.clientId">
        <span class="name">{{ nameOf(user.clientId) }}</span>
        <span v-if="user.isThisBrowser" class="this-browser">This browser</span>
        <span v-if="user.ports.length > 0" class="ports">subscribes to {{ user.ports.join(", ") }}</span>
        <span v-for="ask in user.asks" :key="ask.port" class="asks">asked for {{ ask.port }} at {{ timeOf(ask.ts) }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
h3 {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  margin: 0 0 0.35rem;
  text-transform: uppercase;
}

p,
ul {
  margin: 0;
}

ul {
  list-style: none;
  padding: 0;
}

li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.6rem;
}

.none,
.this-browser,
.ports,
.asks {
  color: var(--f1-quiet);
}
</style>
