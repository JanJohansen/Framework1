<script setup lang="ts">
import { useHome, ViewTemplate } from "../../sdk/index.ts";
const home = useHome();
function approve(client: any) {
  home.waiting.splice(home.waiting.indexOf(client), 1);
  home.approved.push({ name: client.name, administrator: false, connections: 1 });
}
</script>

<template>
  <!-- No left or right panel, so the frame shows neither them nor their buttons. -->
  <ViewTemplate title="Admin">
    <h2>Waiting for approval</h2>
    <p v-if="!home.waiting.length">Nobody is waiting.</p>
    <ul>
      <li v-for="client in home.waiting" :key="client.name" class="waiting">
        <strong class="code">{{ client.code }}</strong><span class="who">{{ client.name }}<small>{{ client.description }}</small></span>
        <button class="primary" @click="approve(client)">Approve</button>
      </li>
    </ul>
    <h2>Approved</h2>
    <table>
      <thead><tr><th>Name</th><th>Administrator</th><th>Connections</th><th></th></tr></thead>
      <tbody>
        <tr v-for="client in home.approved" :key="client.name">
          <td>{{ client.name }}</td><td><input v-model="client.administrator" type="checkbox" role="switch" :aria-label="`${client.name} is an administrator`" /></td><td>{{ client.connections }}</td>
          <td><button @click="home.approved.splice(home.approved.indexOf(client), 1)">Withdraw</button></td>
        </tr>
      </tbody>
    </table>
  </ViewTemplate>
</template>

<style scoped>
.waiting { align-items: center; background: var(--f1-raised); border-radius: var(--f1-radius); display: flex; gap: 1rem; margin-bottom: 0.4rem; padding: 0.6rem 0.75rem; }
.code { font-size: 1.2rem; font-variant-numeric: tabular-nums; }
.who { flex: 1; min-width: 0; overflow-wrap: anywhere; }
small { color: var(--f1-quiet); display: block; }
</style>
