<script setup lang="ts">
/** The roles, and the one that is open with its rules. Which one is open is in the web address, such as `#/admin/roles/guest`. */
import { computed, ref } from "vue";
import { ProgressText, useF1, useViewPath } from "@f1/sdk/vue";
import AskFirst from "./AskFirst.vue";
import type { ShownClient } from "./clients.ts";
import RoleEditor from "./RoleEditor.vue";
import { longestRoleName, type ShownRole } from "./roles.ts";

const { roles, clients, selected, canChange } = defineProps<{ roles: readonly ShownRole[]; clients: readonly ShownClient[]; /** What the address has of the role that is open. */ selected: string | undefined; canChange: boolean }>();
const f1 = useF1();
const changePath = useViewPath();
const open = computed(() => (selected === undefined ? roles[0] : roles.find(({ key }) => key === selected)));
/** Installed plugins are not among the clients in Admin, so the role Plugin has no number. */
const countOf = ({ id }: ShownRole) => clients.filter(({ role }) => role === id).length;
const show = (id: string) => changePath(`roles/${id.slice("role/".length)}`);

/** What a window asks about: a new role, which can be a copy, or the name or the removal of the one that is open. */
const asked = ref<{ what: "add" | "rename" | "remove"; role?: ShownRole }>();
const name = ref("");
function ask(what: "add" | "rename" | "remove", role?: ShownRole) {
  name.value = role === undefined ? "" : what === "add" ? `${role.name} (copy)`.slice(-longestRoleName) : role.name;
  asked.value = { what, ...(role && { role }) };
}
async function carryOut() {
  const { what, role } = asked.value!;
  if (what === "add") show((await f1.call("f1/roles:calls.add", { name: name.value, ...(role && { copyOf: role.id }) })) as string);
  else if (what === "rename") await f1.call(`${role!.id}:calls.rename`, { name: name.value });
  else {
    await f1.call(`${role!.id}:calls.remove`);
    changePath("roles");
  }
}
const title = computed(() => ({ add: asked.value?.role ? `Copy the role ${asked.value.role.name}` : "Add a role", rename: `Rename the role ${asked.value?.role?.name}`, remove: `Remove the role ${asked.value?.role?.name}` })[asked.value?.what ?? "add"]);
const action = computed(() => ({ add: "Add", rename: "Save", remove: "Remove" })[asked.value?.what ?? "add"]);
</script>

<template>
  <div class="roles">
    <section class="card" aria-label="Roles">
      <h2 class="card-heading">Roles</h2>
      <ul>
        <li v-for="role in roles" :key="role.id">
          <button type="button" class="quiet" :aria-current="role.id === open?.id ? 'true' : undefined" @click="show(role.id)">
            <span>{{ role.name }}</span><small v-if="role.id !== 'role/plugin'">{{ countOf(role) === 1 ? "1 client" : `${countOf(role)} clients` }}</small>
          </button>
        </li>
      </ul>
      <p><button type="button" :disabled="!canChange" @click="ask('add')">Add a role …</button></p>
    </section>
    <RoleEditor v-if="open" :key="open.id" :role="open" :count="countOf(open)" :can-change="canChange" @copy="ask('add', open)" @rename="ask('rename', open)" @remove="ask('remove', open)" />
    <!-- One that has just been added arrives a moment after its address. -->
    <p v-else class="missing"><ProgressText v-if="roles.length === 0" text="Loading" /><template v-else>There is no role “{{ selected }}”.</template></p>
    <AskFirst v-if="asked" :title="title" :action="action" :is-danger="asked.what === 'remove'" :carry-out="carryOut" @close="asked = undefined">
      <p v-if="asked.what === 'remove'">Its rules are deleted. This cannot be undone.</p>
      <label v-else>Name <input v-model="name" required autocomplete="off" :maxlength="longestRoleName" placeholder="Guest room tablet" /></label>
      <p v-if="asked.what === 'add' && !asked.role">Its clients can read everything and use nothing, until you change its base level and add rules.</p>
    </AskFirst>
  </div>
</template>

<style scoped>
.roles {
  align-items: start;
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: 15rem minmax(0, 1fr);
  margin: 0 auto;
  max-width: 72rem;
}

ul {
  list-style: none;
  margin: 0;
  padding: calc(var(--f1-step) * 2);
}

li button {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  justify-content: space-between;
  text-align: left;
  width: 100%;
}

li button span {
  overflow-wrap: anywhere;
}

li button small {
  color: var(--f1-quiet);
  white-space: nowrap;
}

[aria-current] {
  background: var(--f1-raised);
  font-weight: 600;
}

section > p {
  margin: 0 calc(var(--f1-step) * 4) calc(var(--f1-step) * 4);
}

.missing {
  color: var(--f1-quiet);
  margin: 0;
}

label,
input {
  display: block;
}

label {
  margin-top: calc(var(--f1-step) * 4);
}

input {
  box-sizing: border-box;
  margin-top: var(--f1-step);
  width: 100%;
}

@media (max-width: 700px) {
  .roles {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
