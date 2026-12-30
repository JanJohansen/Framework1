<script setup lang="ts">
/**
 * Lets the user choose how the object looks, when a plugin has made a look for it. With one, there is a small button that shows the generic look and
 * the other one in turn. With several, there is a list with all of them. A look that could not be shown is replaced by the generic one, and the reason is here.
 */
import { genericLook, type Look } from "@f1/sdk/vue";

defineProps<{
  uis: readonly Look[];
  /** The one that is chosen. `undefined` is the generic look. */
  chosen: Look | undefined;
  /** Why the chosen one is not shown. */
  problem?: string;
}>();
const emit = defineEmits<{ choose: [key: string] }>();
</script>

<template>
  <div class="look">
    <p v-if="problem !== undefined && chosen" role="alert">“{{ chosen.label }}” cannot be shown. {{ problem }}</p>
    <button v-if="uis.length === 1" type="button" class="quiet" title="How it is shown" @click="emit('choose', chosen && problem === undefined ? genericLook : uis[0]!.key)">
      {{ problem !== undefined ? "Try again" : chosen ? "Show the generic look" : `Show “${uis[0]!.label}”` }}
    </button>
    <label v-else>
      Look
      <select :value="chosen?.key ?? genericLook" @change="emit('choose', ($event.target as HTMLSelectElement).value)">
        <option v-for="{ key, label } in uis" :key="key" :value="key">{{ label }}</option>
        <option :value="genericLook">Generic</option>
      </select>
    </label>
  </div>
</template>

<style scoped>
.look {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--f1-text-normal);
  gap: var(--f1-step) calc(var(--f1-step) * 4);
  justify-content: flex-end;
}

p {
  color: var(--f1-bad);
  flex: 1 1 15rem;
  margin: 0;
}

label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
}
</style>
