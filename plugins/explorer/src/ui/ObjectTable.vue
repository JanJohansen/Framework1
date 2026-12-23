<script setup lang="ts">
// PROTOTYPE. The table of Objects. It shows what an object is, and no values.
import { ownerTitle, shown } from "./catalogue.ts";
defineProps<{ selected?: string }>();
const emit = defineEmits<{ select: [id: string] }>();
</script>

<template>
  <div class="area">
    <p v-if="shown.length === 0">No object fits. Remove a filter, or search for something else.</p>
    <table v-else>
      <thead><tr><th>Name</th><th class="wide">ID</th><th class="wide">Types</th><th>Owner</th></tr></thead>
      <tbody>
        <tr v-for="one in shown" :key="one.id" :class="{ selected: selected === one.id }" @click="emit('select', one.id)">
          <td><button type="button" class="quiet" @click.stop="emit('select', one.id)"><i v-if="one.error" title="Something is wrong with it">!</i>{{ one.name }}</button></td>
          <td class="wide quiet-text" :title="one.id">{{ one.id }}</td>
          <td class="wide">{{ one.types[0] }}<small v-if="one.types.length > 1" :title="one.types.join(', ')"> +{{ one.types.length - 1 }}</small></td>
          <td>{{ ownerTitle(one.owner) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.area { container-type: inline-size; height: 100%; overflow: auto; }
table { margin-bottom: 3rem; table-layout: fixed; }
th, td, td button { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
th:nth-child(2) { width: 34%; }
th:nth-child(3) { width: 25%; }
th:last-child { width: 8.5rem; }
thead th { background: var(--f1-surface); position: sticky; top: 0; z-index: 1; }
tbody tr { cursor: pointer; }
tbody tr:hover { background: var(--f1-frame); }
tr.selected, tr.selected:hover { background: var(--f1-selected); }
td { padding-block: 0; }
td button { margin-left: -0.65rem; text-align: left; }
.quiet-text, small { color: var(--f1-quiet); }
i { color: var(--f1-bad); font-style: normal; font-weight: 700; margin-right: 0.4rem; }
p { color: var(--f1-quiet); padding: 0 1rem; }
@container (max-width: 620px) { .wide { display: none; } }
</style>
