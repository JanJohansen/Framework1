<script setup lang="ts">
/** Asks before a backup is put back, and says what is lost. */
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { momentText } from "@f1/sdk";
import type { ShownBackup } from "./backups.ts";

defineProps<{ backup: ShownBackup }>();
const emit = defineEmits<{ close: []; restore: [] }>();

const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
// Then the focus returns to the button that opened it.
onBeforeUnmount(() => window.value?.close());
</script>

<template>
  <dialog ref="window" class="card" aria-label="Restore a backup" @close="emit('close')" @click.self="window!.close()">
    <h2>Restore {{ backup.part === "history" ? "the history" : "everything but history" }} from {{ momentText(backup.ts, "minutes") }}?</h2>
    <template v-if="backup.part === 'framework1'">
      <p>Flows, script types, configuration, tags and approved clients become as they were then. What has changed since is lost.</p>
      <p>Browsers and devices that were approved later must be approved again. That can also be this browser, and then you need an administrator code from the computer where F1 runs.</p>
    </template>
    <p v-else>What has been recorded since is lost, except for what plugins can tell F1 again. Nothing else is changed.</p>
    <p>F1 first makes a backup of the current data, and then restarts. Flows do not run during the restart.</p>
    <footer>
      <button type="button" autofocus @click="window!.close()">Cancel</button>
      <button type="button" class="primary" @click="emit('restore')">Restore and restart</button>
    </footer>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: var(--f1-shadow-dialog);
  box-sizing: border-box;
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  padding: calc(var(--f1-step) * 4);
  width: min(34rem, 100vw - 2rem);
}

dialog::backdrop {
  background: var(--f1-shade);
}

h2 {
  color: var(--f1-text);
  font-size: var(--f1-text-large);
  margin: 0;
}

p {
  margin: calc(var(--f1-step) * 3) 0 0;
}

footer {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 3);
  justify-content: flex-end;
  margin-top: calc(var(--f1-step) * 5);
}
</style>
