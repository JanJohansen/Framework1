<script setup lang="ts">
/** The Objects part of the Explorer: every object that exists, one line each. The values come later, when an object is selected. */
import { ViewTemplate } from "@f1/sdk/vue";
import { useObjects } from "./use-objects.ts";

const { rows, isLoaded } = useObjects();
</script>

<template>
  <ViewTemplate title="Explorer">
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="rows.length === 0">There are no objects.</p>
    <div v-else class="list">
      <table>
        <thead>
          <tr><th scope="col">Name</th><th scope="col" class="id">ID</th><th scope="col" class="types">Types</th><th scope="col">Owner</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id" :class="{ offline: !row.online }">
            <td class="name">
              {{ row.name }}
              <span v-if="!row.online" class="mark" :title="`${row.name} is offline`">offline</span>
            </td>
            <td class="id">{{ row.id }}</td>
            <td class="types">{{ row.types.join(", ") }}</td>
            <td class="owner">{{ row.owner }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <template v-if="isLoaded" #footer>{{ rows.length }} {{ rows.length === 1 ? "object" : "objects" }}</template>
  </ViewTemplate>
</template>

<style scoped>
p {
  margin: 0;
  padding: 0.75rem 1rem;
}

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
