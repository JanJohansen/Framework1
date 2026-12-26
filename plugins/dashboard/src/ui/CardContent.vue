<script setup lang="ts">
/**
 * What is on the card of an object: its name, and its ports with their controls. This is what `CardTemplate` shows, and a plugin can fill any of its slots.
 * Without slots, it is the generic look.
 */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { isFilled, TemplateSlot, useIsOffered, useOpenView } from "@f1/sdk/vue";
import { ObjectProperties } from "@f1/explorer-sdk";
import { useCard } from "./card-frame.ts";
import ObjectPort from "./ObjectPort.vue";
import { shownPorts } from "./ports.ts";

const { onOpen } = defineProps<{ onOpen?: () => void }>();
const frame = useCard();
const { shown } = frame;
const openView = useOpenView();
const hasExplorer = useIsOffered(ObjectProperties);

const object = computed(() => shown.object.value);
const name = computed(() => frame.card.name ?? object.value?.name ?? frame.card.object.slice(frame.card.object.lastIndexOf("/") + 1));
const ports = computed(() => shownPorts(shown.ports.value, frame.card.ports, object.value));
const canOpen = computed(() => !shown.isGone.value && (onOpen !== undefined || hasExplorer.value));
const open = () => (onOpen ? onOpen() : openView("explorer", frame.card.object));
const status = computed(() => (shown.isGone.value ? "Gone" : object.value && !object.value.online ? "Offline" : ""));

const body = useTemplateRef("body");
const size = ref({ width: 0, height: 0 });
const observer = new ResizeObserver(([entry]) => (size.value = { width: Math.floor(entry!.contentRect.width), height: Math.floor(entry!.contentRect.height) }));
onMounted(() => body.value && observer.observe(body.value));
onBeforeUnmount(() => observer.disconnect());
</script>

<template>
  <div class="card-content">
    <TemplateSlot as="div" class="heading" :content="$slots.heading" :data="{ name }">
      <component :is="canOpen ? 'button' : 'span'" :type="canOpen ? 'button' : undefined" class="quiet name" :title="canOpen ? `Opens ${name}` : name" @click="canOpen && open()">{{ name }}</component>
      <small v-if="status">{{ status }}</small>
    </TemplateSlot>
    <p v-if="frame.lookProblem" class="problem" role="alert">{{ frame.lookProblem }}</p>
    <div v-if="$slots.body === undefined || isFilled($slots.body, size)" ref="body" class="body" :class="{ own: $slots.body }">
      <TemplateSlot :content="size.width > 0 ? $slots.body : undefined" :data="size">
        <template v-if="$slots.body === undefined">
          <p v-if="shown.isGone.value" class="gone">There is no such object any more.</p>
          <template v-else-if="shown.isLoaded.value">
            <ObjectPort v-for="port in ports" :key="port.name" :port="port" />
            <p v-if="ports.length === 0 && frame.card.ports === undefined" class="gone">It has nothing to show.</p>
          </template>
        </template>
      </TemplateSlot>
    </div>
    <p v-if="shown.problems.value.length > 0" class="problem" role="alert" :title="shown.problems.value.join('\n')">{{ shown.problems.value.join(". ") }}</p>
  </div>
</template>

<style scoped>
.card-content {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.heading {
  align-items: center;
  display: flex;
  flex: none;
  gap: 0.5rem;
  justify-content: space-between;
  min-height: 2rem;
  padding: 0.25rem 0.75rem 0;
}

.name {
  font-weight: 650;
  justify-self: start;
  margin-left: -0.4rem;
  min-width: 0;
  overflow: hidden;
  padding: 0 0.4rem;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

span.name {
  margin-left: 0;
  padding: 0;
}

small {
  color: var(--f1-warning);
  flex: none;
  font-size: 0.75rem;
}

.body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0 0.75rem 0.3rem;
  scrollbar-width: thin;
}

/* It fits what it shows in the room that it is told, which includes the edges. */
.own {
  overflow: hidden;
}

.gone {
  color: var(--f1-quiet);
  font-size: 0.85rem;
  margin: 0.25rem 0;
}

.problem {
  color: var(--f1-bad);
  display: -webkit-box;
  flex: none;
  font-size: 0.8rem;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  margin: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  padding: 0 0.75rem 0.4rem;
}
</style>
