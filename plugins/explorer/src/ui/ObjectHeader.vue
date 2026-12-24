<script setup lang="ts">
/**
 * The top of the selected object: its name, whether it is online, its description, and what else is known of it, such as its room. What is an
 * object itself is a link. Errors that the object reports are shown here too, since they matter more than its values.
 */
import type { LiveObject } from "@f1/sdk";
import type { Fact } from "./links.ts";

defineProps<{ object: LiveObject; facts: readonly Fact[]; errors: readonly string[] }>();
const emit = defineEmits<{ select: [id: string]; showInArchitecture: [] }>();
</script>

<template>
  <header>
    <div class="title">
      <h2>{{ object.name ?? object.id }}</h2>
      <span class="online" :class="{ offline: !object.online }">{{ object.online ? "Online" : "Offline" }}</span>
      <button type="button" class="quiet architecture-link" title="Show in Architecture" aria-label="Show in Architecture" @click="emit('showInArchitecture')">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="15" y="3" width="6" height="6" rx="1" /><rect x="9" y="15" width="6" height="6" rx="1" /><path d="M6 9v3h12V9M12 12v3" /></svg>
      </button>
    </div>
    <p v-if="object.description" class="description">{{ object.description }}</p>
    <dl class="facts" aria-label="Facts">
      <div v-for="fact in facts" :key="fact.title">
        <dt>{{ fact.title }}</dt>
        <dd>
          <template v-for="value in fact.values" :key="value.hint ?? value.text">
            <button v-if="value.id !== undefined" type="button" class="link" :title="value.hint" @click="emit('select', value.id)">{{ value.text }}</button>
            <span v-else :title="value.hint">{{ value.text }}</span>
          </template>
        </dd>
      </div>
      <div>
        <dt>ID</dt>
        <dd><code>{{ object.id }}</code></dd>
      </div>
    </dl>
    <p v-if="!object.online" class="notice" role="status">The object is offline, so its values may be outdated.</p>
    <section v-if="errors.length > 0" aria-label="Errors" class="errors">
      <p v-for="error in errors" :key="error">{{ error }}</p>
    </section>
  </header>
</template>

<style scoped>
header {
  display: grid;
  gap: 0.35rem;
}

.title {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.8rem;
}

h2 {
  color: var(--f1-text);
  font-size: 1.6rem;
  font-weight: 650;
  letter-spacing: -0.01em;
  line-height: 1.2;
  margin: 0;
  min-width: 0;
}

p,
dl,
dd {
  margin: 0;
}

.online {
  background: color-mix(in srgb, var(--f1-good) 16%, transparent);
  border-radius: 2rem;
  color: var(--f1-good);
  font-size: 0.8rem;
  padding: 0.1rem 0.65rem;
}

.online.offline {
  background: color-mix(in srgb, var(--f1-bad) 16%, transparent);
  color: var(--f1-bad);
}

.architecture-link {
  align-items: center;
  display: flex;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0.25rem;
}

.description,
dt {
  color: var(--f1-quiet);
}

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.8rem;
  margin-top: 0.4rem;
}

dt {
  font-size: 0.8rem;
}

dd {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.8rem;
}

code {
  font-size: 0.85em;
}

.link {
  background: none;
  border: none;
  color: var(--f1-accent);
  min-height: 0;
  padding: 0;
  text-align: left;
}

.link:hover {
  background: none;
  text-decoration: underline;
}

/* Large enough for a finger, without moving the lines apart. */
@media (max-width: 700px), (pointer: coarse) {
  .link {
    margin-block: -0.75rem;
    min-width: var(--f1-control);
    padding-block: 0.75rem;
  }
}

.notice {
  color: var(--f1-warning);
}

.errors {
  background: color-mix(in srgb, var(--f1-bad) 14%, transparent);
  border-radius: 0.5rem;
  color: var(--f1-bad);
  margin-top: 0.4rem;
  padding: 0.5rem 0.8rem;
}
</style>
