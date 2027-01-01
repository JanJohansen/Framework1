<script setup lang="ts">
/** The backups of what F1 has saved: which there are, how many are kept, and for an administrator, downloading, uploading and putting one back. */
import { computed, ref, shallowRef } from "vue";
import { momentText, sizeText } from "@f1/sdk";
import { ConfigurationEditor, IconButton, ProgressText } from "@f1/sdk/vue";
import { partText, reasonText, type ShownBackup } from "./backups.ts";
import RestoreDialog from "./RestoreDialog.vue";
import { useBackups } from "./use-backups.ts";

defineProps<{ canChange: boolean }>();
const { status, failure, isUploading, download, downloadCopy, upload, restore } = useBackups();

/** So many are listed until somebody asks for the rest. */
const fewest = 5;
const showsAll = ref(false);
const listed = computed(() => (showsAll.value ? status.value!.backups : status.value!.backups.slice(0, fewest)));
/** The one that the user is asked about. */
const asked = shallowRef<ShownBackup>();

function choose(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) void upload(file);
  // Otherwise, choosing the same file again would do nothing.
  input.value = "";
}

function putBack() {
  void restore(asked.value!);
  asked.value = undefined;
}
</script>

<template>
  <section v-if="status" class="card" aria-label="Backup">
    <h2 class="card-heading">Backup</h2>
    <div class="inside">
      <p>
        Each night at 03:00, by the clock of the computer where F1 runs, F1 copies everything but history: flows, script types, approved clients, configuration and tags. The
        settings of the plugins are in it too, such as passwords and access tokens.
      </p>
      <p>The backups are in <code>{{ status.folder }}</code> on that computer. Keep them where others cannot read them, since they contain your secrets.</p>
      <p v-for="problem in status.problems" :key="problem" class="problem" role="alert">{{ problem }}</p>
      <p v-if="failure" class="problem" role="alert">{{ failure }}</p>
      <p v-if="status.isRestoring"><ProgressText text="Restoring" /> F1 restarts when it is done.</p>
      <p v-else-if="status.restored" role="status">{{ partText(status.restored) }} was restored from {{ momentText(status.restored.ts, "minutes") }}.</p>
      <div class="actions">
        <button type="button" :disabled="!canChange" title="Downloads a copy of the current data" @click="downloadCopy('framework1')">Download now</button>
        <button type="button" :disabled="!canChange" title="Downloads a copy of what has been recorded until now. It can be large" @click="downloadCopy('history')">Download history now</button>
        <label class="upload" :class="{ disabled: !canChange || isUploading }">
          <ProgressText v-if="isUploading" text="Uploading" /><template v-else>Upload a backup</template>
          <input type="file" accept=".sqlite" aria-label="Upload a backup" :disabled="!canChange || isUploading" @change="choose" />
        </label>
      </div>
      <p v-if="status.backups.length === 0">There are no backups yet. The first is made a minute after F1 has started.</p>
      <ul v-else aria-label="Backups">
        <li v-for="backup in listed" :key="backup.name" :title="backup.name">
          <span class="when">{{ momentText(backup.ts, "minutes") }}<small>{{ reasonText(backup) }}</small></span>
          <span>{{ partText(backup) }}<small>{{ sizeText(backup.bytes) }}</small></span>
          <span class="buttons">
            <IconButton icon="download" title="Download" :disabled="!canChange" :label="`Download the backup from ${momentText(backup.ts)}`" @click="download(backup)" />
            <button type="button" :disabled="!canChange || status.isRestoring" :aria-label="`Restore the backup from ${momentText(backup.ts)}`" @click="asked = backup">Restore</button>
          </span>
        </li>
      </ul>
      <button v-if="status.backups.length > fewest" type="button" class="quiet more" :aria-expanded="showsAll" @click="showsAll = !showsAll">
        {{ showsAll ? "Show fewer" : `Show all ${status.backups.length}` }}
      </button>
    </div>
    <ConfigurationEditor object="f1/backup" />
    <RestoreDialog v-if="asked" :backup="asked" @close="asked = undefined" @restore="putBack" />
  </section>
</template>

<style scoped>
.inside {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

p {
  margin: 0;
  overflow-wrap: anywhere;
}

.problem {
  color: var(--f1-bad);
}

.actions,
.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}

/* Looks like the buttons beside it, and is used with the keyboard through what is in it. */
.upload {
  align-items: center;
  background: var(--f1-raised);
  border-radius: var(--f1-radius);
  box-sizing: border-box;
  cursor: pointer;
  display: inline-flex;
  font-weight: 550;
  min-height: var(--f1-control);
  padding: 0 calc(var(--f1-step) * 3);
  position: relative;
}

.upload:hover:not(.disabled) {
  background: color-mix(in srgb, var(--f1-raised), var(--f1-text) 10%);
}

.upload:focus-within {
  outline: 2px solid var(--f1-accent);
  outline-offset: 2px;
}

.upload.disabled {
  color: var(--f1-quiet);
  cursor: not-allowed;
}

.upload input {
  cursor: inherit;
  height: 100%;
  inset: 0;
  opacity: 0;
  position: absolute;
  width: 100%;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: grid;
  gap: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  padding-block: calc(var(--f1-step) * 2);
}

.when {
  font-variant-numeric: tabular-nums;
}

small {
  color: var(--f1-quiet);
  display: block;
}

.more {
  justify-self: start;
}

@media (max-width: 700px) {
  li {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .buttons {
    grid-column: 1 / -1;
  }
}
</style>
