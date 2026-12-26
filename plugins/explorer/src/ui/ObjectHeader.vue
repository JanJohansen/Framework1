<script setup lang="ts">
/** The top of the selected object: its name, whether it is online, and what it is. Everything else that is known of it is in the tab "About". */
import { useShownObject } from "./use-shown-object.ts";

const shown = useShownObject();
</script>

<template>
  <header>
    <div class="title">
      <span class="dot" :class="{ offline: !shown.object.online }" role="img" :aria-label="shown.object.online ? 'Online' : 'Offline'" :title="shown.object.online ? 'Online' : 'Offline'"></span>
      <h2>{{ shown.object.name ?? shown.id }}</h2>
      <button type="button" class="quiet architecture-link" title="Show in Architecture" aria-label="Show in Architecture" @click="shown.showInArchitecture()">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="15" y="3" width="6" height="6" rx="1" /><rect x="9" y="15" width="6" height="6" rx="1" /><path d="M6 9v3h12V9M12 12v3" /></svg>
      </button>
    </div>
    <p v-if="shown.summary">{{ shown.summary }}</p>
  </header>
</template>

<style scoped>
.title {
  align-items: center;
  display: flex;
  gap: 0.6rem;
}

.dot {
  background: var(--f1-good);
  border-radius: 50%;
  flex: none;
  height: 0.6rem;
  width: 0.6rem;
}

.dot.offline {
  background: var(--f1-bad);
}

h2 {
  font-size: 1.6rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.2;
  margin: 0;
  min-width: 0;
}

p {
  color: var(--f1-quiet);
  margin: 0.1rem 0 0;
}

.architecture-link {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex: none;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0.25rem;
}
</style>
