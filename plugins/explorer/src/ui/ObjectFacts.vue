<script setup lang="ts">
/** What is known of the selected object besides its ports: its tags, types and owner, and its ID. What is an object itself is a link. */
import { useShownObject } from "./use-shown-object.ts";

const shown = useShownObject();
</script>

<template>
  <!-- Otherwise it is at the top of the object, which the panel of another plugin does not have. -->
  <p v-if="shown.part !== undefined && shown.description" class="description">{{ shown.description }}</p>
  <dl class="facts" aria-label="Facts">
    <div v-for="fact in shown.facts" :key="fact.title">
      <dt>{{ fact.title }}</dt>
      <dd>
        <template v-for="value in fact.values" :key="value.hint ?? value.text">
          <button v-if="value.id !== undefined" type="button" class="quiet link" :title="value.hint" @click="shown.select(value.id)">{{ value.text }}</button>
          <span v-else :title="value.hint">{{ value.text }}</span>
        </template>
      </dd>
    </div>
    <div>
      <dt>ID</dt>
      <dd><code>{{ shown.id }}</code></dd>
    </div>
  </dl>
</template>

<style scoped>
.description {
  margin: 0 0 calc(var(--f1-step) * 3);
}

.facts {
  display: grid;
  gap: calc(var(--f1-step) * 2);
  margin: 0;
}

.facts > div {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: minmax(4.5rem, 7rem) minmax(0, 1fr);
}

dt {
  color: var(--f1-quiet);
}

dd {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 0 calc(var(--f1-step) * 3);
  margin: 0;
  overflow-wrap: anywhere;
}

code {
  font-size: 0.9em;
}

.link {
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
    margin-block: calc(var(--f1-step) * -3);
    min-width: var(--f1-control);
    padding-block: calc(var(--f1-step) * 3);
  }
}
</style>
