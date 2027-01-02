<script setup lang="ts">
/** Says whether the agents of a definition may use their tools of F1, with a button that approves them for an administrator. Give it a `key` with the definition. */
import { ProgressText } from "@f1/sdk/vue";
import { useAction } from "./use-action.ts";
import { useToolsAccess } from "./use-tools-access.ts";

const { definition, onlyProblems = false } = defineProps<{
  /** The ID of the definition. */
  definition: string;
  /** Shows nothing when they are approved. */
  onlyProblems?: boolean;
}>();
const { state, text, canApprove, approve } = useToolsAccess(definition);
const { isBusy, problem, run } = useAction();
</script>

<template>
  <div v-if="text && !(onlyProblems && state === 'approved')" class="tools-access" :class="{ 'is-problem': state !== 'approved' }">
    <span role="status">{{ text }}</span>
    <button v-if="canApprove" type="button" :disabled="isBusy" @click="run(approve)">Approve</button>
    <ProgressText v-if="isBusy" text="Approving" />
    <span v-if="problem" role="alert">{{ problem }}</span>
  </div>
</template>

<style scoped>
.tools-access { align-items: center; color: var(--f1-quiet); display: flex; flex-wrap: wrap; font-size: var(--f1-text-small); gap: calc(var(--f1-step) * 2); }
.is-problem [role="status"] { color: var(--f1-warning); }
[role="alert"] { color: var(--f1-bad); }
</style>
