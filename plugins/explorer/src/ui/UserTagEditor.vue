<script setup lang="ts">
/**
 * The user tags of the selected object, apart from those of its owner. Somebody whose role has the access level Change to it can remove a value and
 * add one, which is sent at once. Everybody else sees them.
 */
import { computed, reactive, ref } from "vue";
import PortRow from "./PortRow.vue";
import { messageOf } from "./object-details.ts";
import { userTagAfterAdding, userTagAfterRemoving } from "./user-tags.ts";

const { userTags, canChange, change } = defineProps<{
  userTags: Readonly<Record<string, string[]>>;
  canChange: boolean;
  /** Sends the tags that have changed, where `null` removes one. It fails with a text when F1 refuses. */
  change: (changed: Record<string, string[] | null>) => Promise<void>;
}>();
const entries = computed(() => Object.entries(userTags));
const added = reactive({ name: "", value: "" });
const failure = ref("");

async function send(changed: Record<string, string[] | null>): Promise<boolean> {
  failure.value = "";
  try {
    await change(changed);
    return true;
  } catch (error) {
    failure.value = messageOf(error);
    return false;
  }
}

async function add() {
  const values = userTagAfterAdding(userTags, added.name, added.value);
  if (values !== undefined && (await send({ [added.name.trim()]: values }))) added.value = "";
}

async function remove(name: string, value: string) {
  const values = userTagAfterRemoving(userTags, name, value);
  if (values !== undefined) await send({ [name]: values });
}
</script>

<template>
  <PortRow v-for="[name, values] in entries" :key="name" :name="name">
    <span class="values">
      <span v-for="value in values" :key="value" class="user-tag">
        {{ value }}<button v-if="canChange" type="button" class="quiet" :aria-label="`Remove ${name} ${value}`" title="Remove" @click="remove(name, value)">×</button>
      </span>
    </span>
  </PortRow>
  <form v-if="canChange" @submit.prevent="add">
    <label>Name <input v-model="added.name" type="text" aria-label="Tag name" placeholder="zone" /></label>
    <label>Value <input v-model="added.value" type="text" aria-label="Tag value" placeholder="upstairs" /></label>
    <button type="submit">Add user tag</button>
  </form>
  <p v-if="failure" class="problem" role="alert">{{ failure }}</p>
</template>

<style scoped>
.values {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 1.5);
  justify-content: flex-end;
}

.user-tag {
  align-items: center;
  background: var(--f1-raised);
  border-radius: 100vmax;
  display: inline-flex;
  min-height: var(--f1-control);
  padding-left: calc(var(--f1-step) * 3);
}

.user-tag:not(:has(button)) {
  padding-right: calc(var(--f1-step) * 3);
}

.quiet {
  border-radius: 100vmax;
  color: var(--f1-quiet);
  min-width: var(--f1-control);
  padding: 0;
}

form {
  align-items: end;
  border-top: 1px solid var(--f1-line);
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2.5);
  padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 4);
}

label {
  color: var(--f1-quiet);
  display: grid;
  flex: 1 1 8rem;
  font-size: var(--f1-text-small);
  grid-template-columns: minmax(0, 1fr);
  max-width: 16rem;
  min-width: 0;
}

.problem {
  color: var(--f1-bad);
  margin: 0;
  padding: 0 calc(var(--f1-step) * 4) calc(var(--f1-step) * 2.5);
}
</style>
