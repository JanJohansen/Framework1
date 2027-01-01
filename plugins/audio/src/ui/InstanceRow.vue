<script setup lang="ts">
/** One instance on the page Audio: its name, which can be changed, what it does right now, a button that removes it, and what is wrong. Its own fields are in the slot. */
import { useId } from "vue";
import { IconButton } from "@f1/sdk/vue";

defineProps<{ name: string; canChange: boolean; /** What it does right now, such as "Playing". */ activity?: string | undefined; problems: readonly string[] }>();
const emit = defineEmits<{ rename: [name: string]; remove: [] }>();
const id = useId();
</script>

<template>
  <article :aria-label="name">
    <header>
      <div class="name">
        <label :for="id">Name</label>
        <input :id="id" maxlength="80" :value="name" :disabled="!canChange" @change="emit('rename', ($event.target as HTMLInputElement).value)" />
      </div>
      <span v-if="activity" class="activity" role="status">{{ activity }}</span>
      <span class="space" />
      <IconButton v-if="canChange" icon="remove" :label="`Remove ${name}`" title="Remove" is-danger @click="emit('remove')" />
    </header>
    <slot />
    <p v-for="problem in problems" :key="problem" role="alert">{{ problem }}</p>
  </article>
</template>

<style scoped>
article {
  border-top: 1px solid var(--f1-line);
  display: grid;
  gap: calc(var(--f1-step) * 2.5);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

header {
  align-items: end;
  display: flex;
  gap: calc(var(--f1-step) * 3);
}

.name {
  display: grid;
  flex: 0 1 20rem;
  gap: var(--f1-step);
  min-width: 0;
}

label {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

.name input {
  box-sizing: border-box;
  min-width: 0;
  width: 100%;
}

.activity {
  align-self: center;
  color: var(--f1-good);
}

.space {
  flex: 1;
}

p {
  margin: 0;
}
</style>
