<script setup lang="ts">
import { useHome, ViewTemplate } from "../../sdk/index.ts";
const home = useHome();
const titles: Record<string, string> = { admin: "Admin", explorer: "Explorer", "home-assistant": "Home Assistant", lamps: "Lamps", "wall-panel": "Own look" };
/** Without another one, nobody could approve anyone from the page any more. */
const isLastAdministrator = (client: any) => client.administrator && !client.disabled && home.approved.filter((other: any) => other.administrator && !other.disabled).length === 1;
function approve(client: any) {
  home.waiting.splice(home.waiting.indexOf(client), 1);
  home.approved.push({ name: client.name, administrator: false, connections: 1, disabled: false });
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
    <h2>Clients</h2>
    <table>
      <thead><tr><th>Name</th><th>Connections</th><th>Administrator</th><th>Disabled</th><th></th></tr></thead>
      <tbody>
        <tr v-for="client in home.approved" :key="client.name" :class="{ off: client.disabled }">
          <td>{{ client.name }}</td><td>{{ client.disabled ? 0 : client.connections }}</td>
          <td><input v-model="client.administrator" type="checkbox" role="switch" :disabled="isLastAdministrator(client)" :aria-label="`${client.name} is an administrator`" /></td>
          <td><input v-model="client.disabled" type="checkbox" role="switch" :disabled="isLastAdministrator(client)" :aria-label="`${client.name} is disabled`" /></td>
          <!-- It cannot be undone, so it is offered only for a client that is disabled already. -->
          <td class="last"><button v-if="client.disabled" @click="home.approved.splice(home.approved.indexOf(client), 1)">Withdraw</button></td>
        </tr>
      </tbody>
    </table>
    <h2>Plugins</h2>
    <table>
      <thead><tr><th>Name</th><th>Disabled</th></tr></thead>
      <tbody>
        <tr v-for="(isDisabled, name) in home.plugins" :key="name" :class="{ off: isDisabled }">
          <td>{{ titles[name] }}</td><td><input v-model="home.plugins[name]" type="checkbox" role="switch" :disabled="name === 'admin'" :aria-label="`${titles[name]} is disabled`" /></td>
        </tr>
      </tbody>
    </table>
  </ViewTemplate>
</template>

<style scoped>
.waiting { align-items: center; background: var(--f1-raised); border-radius: var(--f1-radius); display: flex; gap: 1rem; margin-bottom: 0.4rem; padding: 0.6rem 0.75rem; }
.code { font-size: 1.2rem; font-variant-numeric: tabular-nums; }
.who { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.off td:first-child { color: var(--f1-quiet); text-decoration: line-through; }
.last { height: 1.9rem; text-align: right; width: 6rem; }
small { color: var(--f1-quiet); display: block; }
</style>
