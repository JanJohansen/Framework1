<script setup lang="ts">
/**
 * The table of objects, one line each: name, ID, types and owner, with a mark for what is offline. It shows what it is given, in
 * its order. The name of a line is a button, which tells the view that the object was chosen.
 */
import type { ObjectRow } from "./objects.ts";

const { selected } = defineProps<{ rows: readonly ObjectRow[]; selected?: string }>();
const emit = defineEmits<{ select: [id: string] }>();
</script>

<template>
  <div class="list">
    <table>
      <thead>
        <tr><th scope="col">Name</th><th scope="col" class="id">ID</th><th scope="col" class="types">Types</th><th scope="col">Owner</th></tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id" class="row" :class="{ offline: !row.online, selected: row.id === selected }" @click="emit('select', row.id)">
          <td class="name">
            <button type="button" class="quiet choose" :title="row.description || undefined" :aria-current="row.id === selected ? 'true' : undefined" @click="emit('select', row.id)">{{ row.name }}</button>
            <span v-if="!row.online" class="mark" :title="`${row.name} is offline`">offline</span>
          </td>
          <td class="id">{{ row.id }}</td>
          <td class="types">{{ row.types.join(", ") }}</td>
          <td class="owner">{{ row.owner }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
table {
  width: 100%;
}

td,
th {
  overflow-wrap: anywhere;
  text-align: left;
  vertical-align: top;
}

.name {
  min-width: 8rem;
}

.mark {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  margin-left: 0.5rem;
  white-space: nowrap;
}

.offline .name {
  color: var(--f1-quiet);
}

.choose {
  font: inherit;
  padding: 0;
  text-align: left;
}

.selected {
  background: var(--f1-selected);
}

/* The whole row shows that it can be clicked, so the name does not need its own hover. A selected row keeps its colour. */
.row {
  cursor: pointer;
}

.row:hover:not(.selected) {
  background: var(--f1-raised);
}

.choose:hover {
  background: none;
}

/* The room of the table, not the window, decides: the ID goes first when it is little, and then the types. A phone keeps the name and the owner. */
.list {
  container: objects / inline-size;
}

@container objects (max-width: 42rem) {
  .id {
    display: none;
  }
}

@container objects (max-width: 30rem) {
  .types {
    display: none;
  }
}
</style>
