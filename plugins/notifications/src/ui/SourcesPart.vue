<script setup lang="ts">
/** Where notifications come from. Which sources are enabled, the severity of their notifications and the recipients are chosen here, which needs the access level Change to the source. */
import { computed, ref } from "vue";
import { notificationSource, notificationSourceConfig } from "@f1/sdk";
import { SwitchControl, useF1, type PageAccess } from "@f1/sdk/vue";

const { access } = defineProps<{ access: PageAccess }>();
const f1 = useF1();
const found = f1.subscribe({ type: notificationSource }, ["config", "description"]);

type Field = keyof typeof notificationSourceConfig;
const sources = computed(() =>
  Object.values(found.data)
    .map((source) => {
      const { config = {} } = source as { config?: Partial<Record<Field, unknown>> };
      const valueOf = (field: Field) => config[field] ?? notificationSourceConfig[field].default;
      return { id: source.id, canChange: access.allows(source, "change") && f1.connection === "connected", name: source.name ?? source.id, description: source.description, isOnline: source.online, enabled: valueOf("enabled") === true, level: valueOf("level") as string, to: valueOf("to") as string };
    })
    .sort((first, second) => first.name.localeCompare(second.name)),
);

const chosenIn = (event: Event) => (event.target as HTMLSelectElement).value;
const problem = ref("");
async function change(id: string, field: Field, value: unknown) {
  problem.value = "";
  try {
    await f1.patch(id, { config: { [field]: value } });
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  }
}
</script>

<template>
  <section class="card" aria-label="Sources">
    <h2 class="card-heading">Sources</h2>
    <p v-if="access.isKnown && sources.length > 0 && !sources.some(({ canChange }) => canChange)" class="notice">The role {{ access.roleName }} may not change these.</p>
    <p v-if="problem" class="refusal" role="alert">{{ problem }}</p>
    <table>
      <thead>
        <tr><th>Name</th><th>Enabled</th><th>Severity</th><th>Recipients</th></tr>
      </thead>
      <tbody>
        <tr v-for="source in sources" :key="source.id">
          <td>
            {{ source.name }}<small v-if="!source.isOnline"> Offline</small>
            <small v-if="source.description" class="description">{{ source.description }}</small>
          </td>
          <td><SwitchControl :model-value="source.enabled" :disabled="!source.canChange" :label="`Enable ${source.name}`" @update:model-value="(value) => change(source.id, 'enabled', value)" /></td>
          <td>
            <select :value="source.level" :disabled="!source.canChange" :aria-label="`Severity of ${source.name}`" @change="change(source.id, 'level', chosenIn($event))">
              <option v-for="choice in notificationSourceConfig.level.valueType.choices" :key="choice.value" :value="choice.value">{{ choice.name }}</option>
            </select>
          </td>
          <td>
            <select :value="source.to" :disabled="!source.canChange" :aria-label="`Recipients of ${source.name}`" @change="change(source.id, 'to', chosenIn($event))">
              <option v-for="choice in notificationSourceConfig.to.valueType.choices" :key="choice.value" :value="choice.value">{{ choice.name }}</option>
            </select>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
section {
  margin: 0 auto;
  max-width: 60rem;
}

section > p {
  margin: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

table {
  margin-inline: calc(var(--f1-step) * 4);
  width: calc(100% - 2rem);
}

/* The heading of the column says what is on. */
td {
  --f1-switch-text: none;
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
    gap: calc(var(--f1-step) * 2);
    padding: calc(var(--f1-step) * 3) 0;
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
