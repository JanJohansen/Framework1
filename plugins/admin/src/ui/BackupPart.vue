<script setup lang="ts">
/** The backups of what F1 has saved: which there are, how many are kept, and for an administrator, downloading, uploading and putting one back. */
import { computed, ref, shallowRef } from "vue";
import { momentText, sizeText } from "@f1/sdk";
import { ConfigurationEditor } from "@f1/sdk/vue";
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
        Each night at 03:00, by the clock of the computer where F1 runs, F1 copies everything but history: flows, script types, approved clients, configuration and tags. What is in the
        file <code>.env</code> is not in it, such as the token for Home Assistant.
      </p>
      <p>The backups are in <code>{{ status.folder }}</code> on that computer. Keep them where others cannot read them, since they have your secrets in them.</p>
      <p v-for="problem in status.problems" :key="problem" class="problem" role="alert">{{ problem }}</p>
      <p v-if="failure" class="problem" role="alert">{{ failure }}</p>
      <p v-if="status.isRestoring" role="status">A backup is being put back. F1 restarts in a moment.</p>
      <p v-else-if="status.restored" role="status">{{ partText(status.restored) }} was put back from {{ momentText(status.restored.ts, "minutes") }}.</p>
      <div class="actions">
        <button type="button" :disabled="!canChange" title="Downloads a copy of how it is now" @click="downloadCopy('framework1')">Download now</button>
        <button type="button" :disabled="!canChange" title="Downloads a copy of what has been recorded until now. It can be large" @click="downloadCopy('history')">Download history now</button>
        <label class="upload" :class="{ disabled: !canChange || isUploading }">
          {{ isUploading ? "Uploading …" : "Upload a backup" }}
          <input type="file" accept=".sqlite" aria-label="Upload a backup" :disabled="!canChange || isUploading" @change="choose" />
        </label>
      </div>
      <p v-if="status.backups.length === 0">There are no backups yet. The first is made a minute after F1 has started.</p>
      <ul v-else aria-label="Backups">
        <li v-for="backup in listed" :key="backup.name" :title="backup.name">
          <span class="when">{{ momentText(backup.ts, "minutes") }}<small>{{ reasonText(backup) }}</small></span>
          <span>{{ partText(backup) }}<small>{{ sizeText(backup.bytes) }}</small></span>
          <span class="buttons">
            <button type="button" :disabled="!canChange" :aria-label="`Download the backup from ${momentText(backup.ts)}`" @click="download(backup)">Download</button>
            <button type="button" :disabled="!canChange || status.isRestoring" :aria-label="`Put back the backup from ${momentText(backup.ts)}`" @click="asked = backup">Put back</button>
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
  gap: 0.75rem;
  grid-template-columns: minmax(0, 1fr);
  padding: 0.75rem 1rem;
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
  gap: 0.5rem;
}

/* Looks like the buttons beside it, and is used with the keyboard through what is in it. */
.upload {
  align-items: center;
  background: var(--f1-button);
  border-radius: var(--f1-radius);
  box-sizing: border-box;
  cursor: pointer;
  display: inline-flex;
  font-weight: 550;
  min-height: var(--f1-control);
  padding: 0 0.8rem;
  position: relative;
}

.upload:hover:not(.disabled) {
  background: var(--f1-button-over);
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
  gap: 0.35rem 1rem;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  padding-block: 0.5rem;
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
