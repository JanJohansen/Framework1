<script setup lang="ts">
/** Where notifications come from. An administrator chooses which sources are enabled, how serious their notifications are and who gets them. */
import { computed, ref } from "vue";
import { notificationSource, notificationSourceConfig } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";

const { canChange } = defineProps<{ canChange: boolean }>();
const f1 = useF1();
const found = f1.subscribe({ type: notificationSource }, ["config", "description"]);

type Field = keyof typeof notificationSourceConfig;
const sources = computed(() =>
  Object.values(found.data)
    .map((source) => {
      const { config = {} } = source as { config?: Partial<Record<Field, unknown>> };
      const valueOf = (field: Field) => config[field] ?? notificationSourceConfig[field].default;
      return { id: source.id, name: source.name ?? source.id, description: source.description, isOnline: source.online, enabled: valueOf("enabled") === true, level: valueOf("level") as string, to: valueOf("to") as string };
    })
    .sort((first, second) => first.name.localeCompare(second.name)),
);

const problem = ref("");
async function change(id: string, field: Field, event: Event) {
  const control = event.target as HTMLInputElement | HTMLSelectElement;
  problem.value = "";
  try {
    await f1.patch(id, { config: { [field]: control instanceof HTMLInputElement ? control.checked : control.value } });
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  }
}
</script>

<template>
  <section class="card" aria-label="Sources">
    <h2 class="card-heading">Sources</h2>
    <p v-if="!canChange" class="notice">Only an administrator can change these.</p>
    <p v-if="problem" class="refusal" role="alert">{{ problem }}</p>
    <table>
      <thead>
        <tr><th>Name</th><th>Enabled</th><th>Level</th><th>Who gets them</th></tr>
      </thead>
      <tbody>
        <tr v-for="source in sources" :key="source.id">
          <td>
            {{ source.name }}<small v-if="!source.isOnline"> Offline</small>
            <small v-if="source.description" class="description">{{ source.description }}</small>
          </td>
          <td><input type="checkbox" role="switch" :checked="source.enabled" :disabled="!canChange" :aria-label="`Enable ${source.name}`" @change="change(source.id, 'enabled', $event)" /></td>
          <td>
            <select :value="source.level" :disabled="!canChange" :aria-label="`Level of ${source.name}`" @change="change(source.id, 'level', $event)">
              <option v-for="choice in notificationSourceConfig.level.valueType.choices" :key="choice.value" :value="choice.value">{{ choice.name }}</option>
            </select>
          </td>
          <td>
            <select :value="source.to" :disabled="!canChange" :aria-label="`Who gets ${source.name}`" @change="change(source.id, 'to', $event)">
              <option v-for="choice in notificationSourceConfig.to.valueType.choices" :key="choice.value" :value="choice.value">{{ choice.name }}</option>
            </select>
          </td>
        </tr>
      </tbody>
    </table>
    <p><small>“As sent” is what the source itself says, which can be different for each notification.</small></p>
  </section>
</template>

<style scoped>
section {
  margin: 0 auto;
  max-width: 60rem;
}

section > p {
  margin: 0.75rem 1rem;
}

table {
  margin-inline: 1rem;
  width: calc(100% - 2rem);
}

small {
  color: var(--f1-quiet);
}

.description {
  display: block;
}

.notice {
  color: var(--f1-warning);
}

.refusal {
  color: var(--f1-bad);
}

/* Each source is a small card on a phone, where four columns have no room. */
@media (max-width: 700px) {
  thead {
    display: none;
  }

  table,
  tbody {
    display: block;
  }

  tr {
    align-items: center;
    border-bottom: 1px solid var(--f1-line);
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0.75rem 0;
  }

  td {
    border: none;
    padding: 0;
  }

  td:first-child {
    flex: 1 1 70%;
  }
}
</style>
