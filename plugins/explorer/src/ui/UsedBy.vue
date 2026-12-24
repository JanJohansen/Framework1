<script setup lang="ts">
/**
 * "Subscribers" in the panel of the selected object: each client that subscribes to the object, and for the other clients the parts of it that
 * they subscribe to. The client of this browser is marked, and no parts are listed for it, since this panel is one of its subscriptions and
 * it subscribes to all of the object. It follows what each client says of itself, which F1 computes only while it is followed, so it ends
 * when the panel is closed. Nothing here can be changed.
 */
import { computed, ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { activityByClient, usersOf } from "./used-by.ts";

const { id, nameOf } = defineProps<{ id: string; nameOf: (clientId: string) => string }>();
const f1 = useF1();
const clients = f1.subscribe({ type: "client@1" }, ["outputs._subscriptions.value"]);
/** Until then, nobody can be listed, and the panel would say that nobody uses the object. */
const isLoaded = ref(false);
clients.ready.then(() => (isLoaded.value = true));
const users = computed(() => usersOf(id, activityByClient(clients.data), `client/${f1.name}`));
</script>

<template>
  <section aria-label="Subscribers" class="used-by">
    <h3>Subscribers</h3>
    <div class="indented">
      <p v-if="!isLoaded" class="none">Loading …</p>
      <p v-else-if="users.length === 0" class="none">Nobody subscribes to it right now</p>
      <ul v-else>
        <li v-for="user in users" :key="user.clientId">
          <span class="name">{{ nameOf(user.clientId) }}</span>
          <span v-if="user.isThisBrowser" class="this-browser">This browser</span>
          <span v-else class="ports">subscribes to {{ user.ports.join(", ") }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
h3 {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  margin: 0 0 0.35rem;
  text-transform: uppercase;
}

.indented {
  padding-left: 0.75rem;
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
.ports {
  color: var(--f1-quiet);
}
</style>
