<script setup lang="ts">
/**
 * "Subscribers" in the panel of the selected object: each client that subscribes to the object, and for the other clients the parts of it that
 * they subscribe to. The client of this browser is marked, and no parts are listed for it, since this panel is one of its subscriptions and
 * it subscribes to all of the object. It follows what each client says of itself, which F1 computes only while it is followed, so this
 * is made when its part is opened, and ends when it is closed. Nothing here can be changed.
 */
import { computed, ref } from "vue";
import { ProgressText, useF1 } from "@f1/sdk/vue";
import PortRow from "./PortRow.vue";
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
  <div class="used-by">
    <p v-if="!isLoaded"><ProgressText text="Loading" /></p>
    <p v-else-if="users.length === 0">Nobody subscribes to it right now</p>
    <PortRow v-for="user in users" v-else :key="user.clientId" :name="nameOf(user.clientId)">
      <span class="ports">{{ user.isThisBrowser ? "This browser" : `subscribes to ${user.ports.join(", ")}` }}</span>
    </PortRow>
  </div>
</template>

<style scoped>
p {
  border-top: 1px solid var(--f1-line);
  margin: 0;
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

p,
.ports {
  color: var(--f1-quiet);
}
</style>
