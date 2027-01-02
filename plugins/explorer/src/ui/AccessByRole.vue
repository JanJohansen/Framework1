<script setup lang="ts">
/** What each role may do with the selected object, and which rule decides it. F1 checks it in the same way. */
import { computed } from "vue";
import { accessLevelTexts, accessOfClient, readAccessRules, ruleText, type LiveObject } from "@f1/sdk";
import { useCanOpenView, useF1 } from "@f1/sdk/vue";
import PortRow from "./PortRow.vue";
import { useShownObject } from "./use-shown-object.ts";

const shown = useShownObject();
const roles = useF1().subscribe({ type: "role@1" }, ["outputs"]);
const canOpenAdmin = useCanOpenView("admin");
const rows = computed(() =>
  Object.values(roles.data)
    .map(({ id, name, outputs }) => {
      // No client has an empty name, so it is never the owner.
      const { level, reason } = accessOfClient({ name: "", role: id, rules: readAccessRules(outputs as LiveObject["outputs"]) }, shown.object);
      return { id, name: name ?? id, level: accessLevelTexts[level], why: ruleText(reason) };
    })
    .sort((first, second) => first.name.localeCompare(second.name)),
);
</script>

<template>
  <PortRow v-for="{ id, name, level, why } in rows" :key="id" :name="name">
    <span :title="level.description"><strong>{{ level.name }}</strong> <small>because of <component :is="canOpenAdmin ? 'a' : 'span'" :href="canOpenAdmin ? `#/admin/roles/${id.slice('role/'.length)}` : undefined">{{ why }}</component></small></span>
  </PortRow>
  <p>Its owner, {{ shown.object.owner ?? shown.id.slice(0, shown.id.indexOf("/")) }}, may do everything with it.</p>
</template>

<style scoped>
small,
p {
  color: var(--f1-quiet);
}

p {
  font-size: var(--f1-text-small);
  margin: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
}
</style>
