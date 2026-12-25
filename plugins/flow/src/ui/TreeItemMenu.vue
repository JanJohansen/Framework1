<script setup lang="ts">
/** What can be done to a flow or a folder in the tree, behind a small button. */
import SmallMenu from "./SmallMenu.vue";

const { name, isFolder } = defineProps<{ name: string; isFolder: boolean; canGoUp: boolean; canGoDown: boolean }>();
const emit = defineEmits<{ step: [step: "up" | "down"]; begin: [action: "rename" | "remove" | "flow" | "folder"]; export: []; import: [] }>();
</script>

<template>
  <SmallMenu :label="`More for ${name}`">
    <template v-if="isFolder">
      <button type="button" class="quiet" @click="emit('begin', 'flow')">New flow</button>
      <button type="button" class="quiet" @click="emit('begin', 'folder')">New folder</button>
    </template>
    <button type="button" class="quiet" @click="emit('begin', 'rename')">Rename</button>
    <button type="button" class="quiet" :disabled="!canGoUp" @click="emit('step', 'up')">Move up</button>
    <button type="button" class="quiet" :disabled="!canGoDown" @click="emit('step', 'down')">Move down</button>
    <button v-if="isFolder" type="button" class="quiet" title="Puts what is in a file in this folder" @click="emit('import')">Import …</button>
    <button type="button" class="quiet" @click="emit('export')">Export …</button>
    <button type="button" class="quiet" :title="isFolder ? 'What is in it stays' : undefined" @click="emit('begin', 'remove')">{{ isFolder ? "Remove the folder" : "Remove …" }}</button>
  </SmallMenu>
</template>
