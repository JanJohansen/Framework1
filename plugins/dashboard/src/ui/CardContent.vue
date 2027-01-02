<script setup lang="ts">
/**
 * What is on the card of an object: its name, and its ports with their controls. This is what `CardTemplate` shows, and a plugin can fill any of its slots.
 * Without slots, it is the generic look.
 */
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, useSlots, useTemplateRef, watch } from "vue";
import type { CardPortInfo } from "@f1/dashboard-sdk";
import { Icon, isFilled, TemplateSlot, useCanOpenView, useOpenView, ValueControl } from "@f1/sdk/vue";
import type { CardPart } from "../types/layout.ts";
import { useCard } from "./card-frame.ts";
import { useTellHeight, useTellParts } from "./card-parts.ts";
import { lastSeen, stateOnCard, switchOf } from "./card-state.ts";
import DoesNotAnswer from "./DoesNotAnswer.vue";
import ObjectPort from "./ObjectPort.vue";
import { cardRows, type CardPort } from "../types/ports.ts";

const { onOpen, minHeight = 0, toEdges = false } = defineProps<{ onOpen?: () => void; minHeight?: number; toEdges?: boolean }>();
const slots = useSlots();
const frame = useCard();
const { shown } = frame;
const openView = useOpenView();
const hasExplorer = useCanOpenView("explorer");

const object = computed(() => shown.object.value);
const name = computed(() => frame.card.name ?? object.value?.name ?? frame.card.object.slice(frame.card.object.lastIndexOf("/") + 1));
const canOpen = computed(() => !shown.isGone.value && (onOpen !== undefined || hasExplorer.value));
const open = () => (onOpen ? onOpen() : openView("explorer", frame.card.object));
const isOffline = computed(() => object.value !== undefined && !object.value.online);
const status = computed(() => (shown.isGone.value ? "Gone" : isOffline.value ? "Offline" : ""));
/** What a plugin has made is shown also without contact, since it knows best what it is worth then. */
const isGeneric = computed(() => !["heading", "ports", "body", "card"].some((name) => slots[name] !== undefined));
/** Whether it is on, for the heading, and for the colour of the card. */
const state = computed(() => stateOnCard(shown.ports.value, shown.valueOf));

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
/** What may not be used has no buttons. Why is said below. */
const canBeShown = (port: CardPort) => !port.isCall || shown.whyNotUsed.value === undefined;
const rowsOf = (): Row[] =>
  portsNow().shown.filter(canBeShown).map((port) => {
    const own = slotsOf(port).find(({ content, data }) => isFilled(content, data));
    return { port, ...(own && { own }) };
  });

/** What is drawn now. The switch is in the heading of the generic look when it is one of the ports that are shown, and has no row of its own then. */
function drawn(): { rows: Row[]; toggle?: CardPort } {
  const rows = shown.isLoaded.value ? rowsOf() : [];
  const port = isGeneric.value && !isHidden("heading") && shown.whyNotUsed.value === undefined ? switchOf(shown.ports.value) : undefined;
  const inHeading = port && rows.find((row) => row.port.name === port.name && row.own === undefined);
  return inHeading ? { rows: rows.filter((row) => row !== inHeading), toggle: inHeading.port } : { rows };
}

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
const root = useTemplateRef("root");
/**
 * How high the place of the card has to be for all of it to be seen, in the pixels of the grid. The rows fill the room that there is, so they are measured one by one. A look that has a part of its
 * own, or all of the card, fills any height.
 */
function heightNeeded(): number | undefined {
  const content = root.value;
  if (!content || !shown.isLoaded.value || slots.body !== undefined) return undefined;
  const heightOf = (element: HTMLElement) => {
    if (!element.classList.contains("ports")) return element.offsetHeight;
    const rows = [...element.children] as HTMLElement[];
    const { paddingTop, paddingBottom } = getComputedStyle(element);
    return (rows.length === 0 ? 0 : rows.at(-1)!.offsetTop + rows.at(-1)!.offsetHeight - rows[0]!.offsetTop) + parseFloat(paddingTop) + parseFloat(paddingBottom);
  };
  const around = content.closest<HTMLElement>("[data-card]")!.offsetHeight - content.offsetHeight;
  return around + ([...content.children] as HTMLElement[]).reduce((sum, element) => sum + heightOf(element), 0);
}
const tellHeight = useTellHeight(frame.card.key);
/** Only when it is there with its rows, so that whoever waits for the height gets the right one. */
const tellAll = () => {
  tell();
  tellHeight(heightNeeded() === undefined ? undefined : heightNeeded);
};
onMounted(tellAll);
onUpdated(tellAll);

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
  <DoesNotAnswer v-else-if="isOffline && isGeneric" :name="name" :last-seen="lastSeen(object)" :can-open="canOpen" @open="open" />
  <div v-else ref="root" class="card-content" :class="{ on: state?.isOn }" :style="state?.isOn ? { '--light': state.light } : undefined" role="group" :aria-label="name">
    <template v-for="{ rows, toggle } in [drawn()]">
      <TemplateSlot v-if="!isHidden('heading')" as="div" class="heading" :class="{ 'with-switch': toggle }" :content="$slots.heading" :data="{ name }">
        <span v-if="toggle" class="round"><Icon :name="state?.isLamp ? 'lamp' : 'power'" /></span>
        <component :is="canOpen ? 'button' : 'span'" :type="canOpen ? 'button' : undefined" class="quiet name" :title="canOpen ? `Opens ${name}` : name" @click="canOpen && open()"><span class="line">{{ name }}</span><small v-if="toggle && state?.text" class="line">{{ state.text }}</small></component>
        <span v-if="status" class="status"><Icon name="warning" /><small>{{ status }}</small></span>
        <span v-if="toggle" class="switch"><ValueControl :label="`${toggle.label} of ${name}`" :value-type="toggle.input!.valueType" :model-value="shown.valueOf(toggle.name)" :disabled="object?.online !== true" @update:model-value="(value) => shown.set(toggle.name, value)" /></span>
      </TemplateSlot>
      <p v-if="frame.lookProblem" class="problem" role="alert">{{ frame.lookProblem }}</p>
      <div v-if="$slots.ports ? isFilled($slots.ports) && !isHidden('ports') : !$slots.body || rows.length > 0" class="ports" :class="{ above: $slots.body && !isHidden('body') }">
        <TemplateSlot :content="$slots.ports">
          <p v-if="shown.isGone.value" class="gone">There is no such object any more.</p>
          <template v-for="{ port, own } in rows" :key="port.name">
            <div v-if="own" class="own-row" :title="port.description"><TemplateSlot :content="own.content" :data="own.data" /></div>
            <ObjectPort v-else :port="port" :is-in-heading="toggle !== undefined && state?.said.includes(port.name)" />
          </template>
          <p v-if="shown.isLoaded.value && !shown.isGone.value && rows.length === 0 && !toggle && frame.card.ports === undefined" class="gone">It has nothing to show.</p>
        </TemplateSlot>
      </div>
    </template>
    <div v-if="$slots.body && !isHidden('body') && isFilled($slots.body, size)" ref="body" class="body own" :class="{ 'to-edges': toEdges }" :style="{ minHeight: `${minHeight}px` }">
      <TemplateSlot :content="size.width > 0 ? $slots.body : undefined" :data="size" />
    </div>
    <small v-if="shown.whyNotUsed.value" class="read-only">{{ shown.whyNotUsed.value }}</small>
    <p v-if="shown.problems.value.length > 0" class="problem" role="alert" :title="shown.problems.value.join('\n')">{{ shown.problems.value.join(". ") }}</p>
  </div>
</template>

<style scoped>
.read-only {
  color: var(--f1-quiet);
  flex: none;
  padding: 0 calc(var(--f1-step) * 3) calc(var(--f1-step) * 2);
}

.card-content {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* What is on has its light, so that one sees it from across the room. The border belongs to what is around it. */
.on {
  --f1-control-fill: var(--light);
  background: linear-gradient(150deg, color-mix(in oklab, var(--light) 32%, var(--f1-card)), color-mix(in oklab, var(--light) 12%, var(--f1-card)));
  border-radius: inherit;
  box-shadow: 0 0 0 1px color-mix(in oklab, var(--light) 35%, var(--f1-card));
}

.heading {
  align-items: center;
  display: flex;
  flex: none;
  gap: calc(var(--f1-step) * 2);
  justify-content: space-between;
  min-height: 2rem;
  padding: var(--f1-step) calc(var(--f1-step) * 3) 0;
}

.name {
  font-weight: 650;
  justify-self: start;
  margin-left: calc(var(--f1-step) * -1.5);
  min-width: 0;
  overflow: hidden;
  padding: 0 calc(var(--f1-step) * 1.5);
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

span.name {
  margin-left: 0;
  padding: 0;
}

.line {
  display: block;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
}

.name small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: 400;
}

.on .name small {
  color: color-mix(in srgb, var(--f1-text) 80%, var(--light));
}

.with-switch {
  min-height: 2.75rem;
}

.with-switch .name {
  flex: 1;
}

.round {
  background: var(--f1-raised);
  border-radius: 50%;
  color: var(--f1-quiet);
  display: grid;
  flex: none;
  height: 2.125rem;
  place-items: center;
  width: 2.125rem;
}

.on .round {
  background: color-mix(in srgb, var(--light) 28%, transparent);
  color: var(--light);
}

.switch {
  --f1-switch-text: none;
  flex: none;
}

.status {
  align-items: center;
  color: var(--f1-bad);
  display: flex;
  flex: none;
  font-weight: 600;
  gap: var(--f1-step);
}

@container card (max-width: 11rem) {
  .round {
    display: none;
  }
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
  padding: 0 calc(var(--f1-step) * 3) var(--f1-step);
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
  font-size: var(--f1-text-small);
  gap: calc(var(--f1-step) * 2);
  min-height: 20px;
}

/* It fits what it shows in the room that it is told. */
.body {
  flex: 1 0 0;
  overflow: hidden;
  padding: 0 calc(var(--f1-step) * 3) var(--f1-step);
}

.to-edges {
  padding: 0;
  position: relative;
}

/* A card that is only a few rows high has room for what is used on it, and not for the name too. */
@container card (max-height: 3.9rem) {
  .heading:not(.with-switch) {
    display: none;
  }

  /* The switch is what matters most. */
  .with-switch {
    box-sizing: border-box;
    height: 100%;
    min-height: 0;
    padding-block: 0;
  }

  .with-switch ~ .ports {
    display: none;
  }

  .ports:not(.above) {
    align-content: center;
    padding-block: 0;
  }
}

.gone {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  margin: var(--f1-step) 0;
}

.problem {
  color: var(--f1-bad);
  display: -webkit-box;
  flex: none;
  font-size: var(--f1-text-small);
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  margin: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  padding: 0 calc(var(--f1-step) * 3) calc(var(--f1-step) * 1.5);
}
</style>
