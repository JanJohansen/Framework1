<script setup lang="ts">
/**
 * What is on the card of an object: its name, and its ports with their controls. This is what `CardTemplate` shows, and a plugin can fill any of its slots.
 * Without slots, it is the generic look.
 */
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, useSlots, useTemplateRef, watch } from "vue";
import type { CardPortInfo } from "@f1/dashboard-sdk";
import { isFilled, TemplateSlot, useIsOffered, useOpenView } from "@f1/sdk/vue";
import { ObjectProperties } from "@f1/explorer-sdk";
import type { CardPart } from "../types/layout.ts";
import { useCard } from "./card-frame.ts";
import { useTellParts } from "./card-parts.ts";
import ObjectPort from "./ObjectPort.vue";
import { cardRows, type CardPort } from "../types/ports.ts";

const { onOpen, minHeight = 0, toEdges = false } = defineProps<{ onOpen?: () => void; minHeight?: number; toEdges?: boolean }>();
const slots = useSlots();
const frame = useCard();
const { shown } = frame;
const openView = useOpenView();
const hasExplorer = useIsOffered(ObjectProperties);

const object = computed(() => shown.object.value);
const name = computed(() => frame.card.name ?? object.value?.name ?? frame.card.object.slice(frame.card.object.lastIndexOf("/") + 1));
const canOpen = computed(() => !shown.isGone.value && (onOpen !== undefined || hasExplorer.value));
const open = () => (onOpen ? onOpen() : openView("explorer", frame.card.object));
const status = computed(() => (shown.isGone.value ? "Gone" : object.value && !object.value.online ? "Offline" : ""));

interface Row {
  readonly port: CardPort;
  /** What a look has made for it, instead of the control or the value. */
  readonly own?: ReturnType<typeof slotsOf>[number];
}

/** What a look has made for a port. One that is both an input and an output has one row here, and a look can have made something for either side. */
function slotsOf(port: CardPort) {
  const roles = [...(port.output ? ["output" as const] : []), ...(port.input ? ["input" as const] : []), ...(port.isCall ? ["call" as const] : [])];
  return roles.map((role) => {
    const value = port.isCall || port.output?.isEvent ? undefined : shown.valueOf(port.name);
    const info: CardPortInfo = { role, name: port.name, label: port.label, ...(port.description !== undefined && { description: port.description }), ...(value !== undefined && { value }) };
    return { content: slots[`${role}:${port.name}`], data: { port: info } };
  });
}
const isHidden = (part: CardPart) => frame.card.hides?.includes(part) === true;

/** Called while the card is drawn, since slots are functions that Vue does not follow. */
function portsNow() {
  const look = {
    isMade: (port: CardPort) => slotsOf(port).some(({ content, data }) => isFilled(content, data)),
    isRemoved: (port: CardPort) => slotsOf(port).every(({ content, data }) => content !== undefined && !isFilled(content, data)),
    hasBody: slots.body !== undefined,
  };
  return cardRows(shown.ports.value, look, frame.card.ports, object.value);
}
const rowsOf = (): Row[] =>
  portsNow().shown.map((port) => {
    const own = slotsOf(port).find(({ content, data }) => isFilled(content, data));
    return { port, ...(own && { own }) };
  });

const tellParts = useTellParts(frame.card.key);
function tell() {
  const isRemoved = (name: "heading" | "ports" | "body", data: object = {}) => slots[name] !== undefined && !isFilled(slots[name], data);
  const { available, shown: seen } = portsNow();
  const hasGroup = slots.ports !== undefined;
  tellParts({
    isWhole: slots.card !== undefined,
    parts: [
      ...(isRemoved("heading", { name: name.value }) ? [] : ["heading" as const]),
      ...(hasGroup && !isRemoved("ports") ? ["ports" as const] : []),
      ...(slots.body && !isRemoved("body", size.value) ? ["body" as const] : []),
    ],
    ports: hasGroup ? [] : available,
    shown: seen.map((port) => port.name),
  });
}
onMounted(tell);
onUpdated(tell);

const whole = useTemplateRef("whole");
const body = useTemplateRef("body");
const size = ref({ width: 0, height: 0 });
const observer = new ResizeObserver(([entry]) => (size.value = { width: Math.floor(entry!.contentRect.width), height: Math.floor(entry!.contentRect.height) }));
onMounted(() =>
  watch(
    () => whole.value ?? body.value,
    (now) => {
      observer.disconnect();
      if (now) observer.observe(now);
    },
    { immediate: true, flush: "post" },
  ),
);
onBeforeUnmount(() => observer.disconnect());
</script>

<template>
  <div v-if="$slots.card" ref="whole" class="whole own"><TemplateSlot :content="size.width > 0 ? $slots.card : undefined" :data="size" /></div>
  <div v-else class="card-content" role="group" :aria-label="name">
    <TemplateSlot v-if="!isHidden('heading')" as="div" class="heading" :content="$slots.heading" :data="{ name }">
      <component :is="canOpen ? 'button' : 'span'" :type="canOpen ? 'button' : undefined" class="quiet name" :title="canOpen ? `Opens ${name}` : name" @click="canOpen && open()">{{ name }}</component>
      <small v-if="status">{{ status }}</small>
    </TemplateSlot>
    <p v-if="frame.lookProblem" class="problem" role="alert">{{ frame.lookProblem }}</p>
    <template v-for="rows in [shown.isLoaded.value ? rowsOf() : []]">
      <div v-if="$slots.ports ? isFilled($slots.ports) && !isHidden('ports') : !$slots.body || rows.length > 0" class="ports" :class="{ above: $slots.body && !isHidden('body') }">
        <TemplateSlot :content="$slots.ports">
          <p v-if="shown.isGone.value" class="gone">There is no such object any more.</p>
          <template v-for="{ port, own } in rows" :key="port.name">
            <div v-if="own" class="own-row" :title="port.description"><TemplateSlot :content="own.content" :data="own.data" /></div>
            <ObjectPort v-else :port="port" />
          </template>
          <p v-if="shown.isLoaded.value && !shown.isGone.value && rows.length === 0 && frame.card.ports === undefined" class="gone">It has nothing to show.</p>
        </TemplateSlot>
      </div>
    </template>
    <div v-if="$slots.body && !isHidden('body') && isFilled($slots.body, size)" ref="body" class="body own" :class="{ 'to-edges': toEdges }" :style="{ minHeight: `${minHeight}px` }">
      <TemplateSlot :content="size.width > 0 ? $slots.body : undefined" :data="size" />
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

/* What fills all of the card is placed from its edges, as in a node. */
.whole {
  border-radius: inherit;
  height: 100%;
  overflow: hidden;
  position: relative;
}

.ports {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0 0.75rem 0.3rem;
  scrollbar-width: thin;
}

/* Without room for all of the rows, the last ones are in a second column, which is not seen. So none of them is cut in half. */
.above {
  align-content: flex-start;
  display: flex;
  flex: 0 1 auto;
  flex-flow: column wrap;
  overflow: hidden;
  padding-bottom: 0;
}

.above > * {
  box-sizing: border-box;
  width: 100%;
}

.own-row {
  align-items: center;
  display: flex;
  font-size: 0.8rem;
  gap: 0.5rem;
  min-height: 20px;
}

/* It fits what it shows in the room that it is told. */
.body {
  flex: 1 0 0;
  overflow: hidden;
  padding: 0 0.75rem 0.3rem;
}

.to-edges {
  padding: 0;
  position: relative;
}

/* A card that is only a few rows high has room for what is used on it, and not for the name too. */
@container card (max-height: 3.9rem) {
  .heading {
    display: none;
  }

  .ports:not(.above) {
    align-content: center;
    padding-block: 0;
  }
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
