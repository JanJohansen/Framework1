<script setup lang="ts">
import { ref } from "vue";
import Icon from "../Icon.vue";
import Spark from "../Spark.vue";
import { found, outputText, portsIn, roomChoices, search, typeChoices, wantedRoom, wantedType } from "../home";
const groups = [{ key: "control", name: "Control" }, { key: "reading", name: "Readings" }, { key: "setting", name: "Settings" }] as const;
const tab = ref("control");
const part = ref("Objects");
const isListOpen = ref(false);
</script>
<template>
  <div class="explorer" :class="{ listed: isListOpen }">
    <aside>
      <v-btn-toggle v-model="part" mandatory density="compact" variant="outlined" divided class="parts"><v-btn v-for="each in ['Objects', 'Programs', 'Architecture']" :key="each" :value="each" size="small">{{ each }}</v-btn></v-btn-toggle>
      <v-text-field v-model="search" label="Search" class="flex-grow-0" />
      <div class="filters"><v-select v-model="wantedType" label="Type" :items="typeChoices" /><v-select v-model="wantedRoom" label="Room" :items="roomChoices" /></div>
      <v-list class="list" lines="two" density="compact" nav color="primary"><v-list-item v-for="each in found" :key="each.name" :title="each.name" :subtitle="`${each.type} · ${each.room}`" :active="each.name === 'Reading lamp'" @click="isListOpen = false"><template v-if="!each.isOnline" #append><v-chip size="x-small" color="error">Offline</v-chip></template></v-list-item><v-list-item v-if="!found.length" title="Nothing fits the search" /></v-list>
    </aside>
    <section>
      <v-btn class="back" variant="text" @click="isListOpen = true"><template #prepend><Icon name="back" /></template>Objects</v-btn>
      <h1 class="text-headline-medium">Reading lamp <v-chip size="small" color="success">Online</v-chip></h1>
      <p class="text-medium-emphasis">Lamp · Living room</p>
      <v-tabs v-model="tab" color="primary" class="mb-4"><v-tab value="control">Control</v-tab><v-tab value="links">Links</v-tab><v-tab value="about">About</v-tab></v-tabs>
      <template v-if="tab === 'control'">
        <v-card v-for="group in groups" :key="group.key" flat border :title="group.name" class="mb-4">
          <v-table density="comfortable">
            <tbody>
              <tr v-for="port in portsIn(group.key)" :key="port.key">
                <td class="label">{{ port.name }}</td>
                <td>
                  <template v-if="port.hasInput">
                    <v-switch v-if="port.type === 'boolean'" v-model="port.value" :aria-label="port.name" />
                    <v-slider v-else-if="port.type === 'number'" v-model="port.value" :min="port.min" :max="port.max" :step="1" :aria-label="port.name" />
                    <v-select v-else-if="port.type === 'choice'" v-model="port.value" :items="port.choices" :aria-label="port.name" max-width="180" />
                    <v-menu v-else-if="port.type === 'color'" :close-on-content-click="false"><template #activator="{ props }"><v-btn v-bind="props" :color="port.value" variant="flat" size="small" :aria-label="port.name" /></template><v-color-picker v-model="port.value" mode="hex" /></v-menu>
                    <v-btn v-else variant="tonal" size="small">Run</v-btn>
                  </template>
                </td>
                <td class="output">{{ outputText(port) }}</td>
                <td class="wide day"><Spark v-if="port.day" :values="port.day" /></td>
                <td class="wide when text-medium-emphasis">{{ port.measured }}</td>
              </tr>
            </tbody>
          </v-table>
        </v-card>
      </template>
      <v-empty-state v-else :title="tab === 'links' ? 'Nothing is linked to this lamp' : 'Philips LCA001'" :text="tab === 'links' ? 'Links are drawn in Flows.' : 'Through Home Assistant'" />
    </section>
  </div>
</template>
<style scoped>
.explorer { display: grid; grid-template-columns: 300px minmax(0, 1fr); height: 100%; }
aside { border-right: 1px solid #ffffff1a; display: flex; flex-direction: column; gap: 12px; min-height: 0; padding: 16px 12px 0; }
.parts { flex: none; }
.parts > * { flex: 1; min-width: 0; }
.filters { display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.list { background: none; flex: 1; margin: 0 -8px; overflow: auto; }
section { container-type: inline-size; overflow: auto; padding: 20px 24px; }
.back { display: none; }
.label { width: 170px; }
.output { font-weight: 600; width: 100px; }
.day { width: 130px; }
.when { text-align: right; width: 120px; }
@container (max-width: 700px) { .wide { display: none; } .label { width: 110px; } .output { width: 90px; } }
@media (max-width: 700px) { .explorer { grid-template-columns: minmax(0, 1fr); } aside, .listed section { display: none; } .listed aside { border: 0; display: flex; } .back { display: inline-flex; } section { padding: 12px; } }
</style>
