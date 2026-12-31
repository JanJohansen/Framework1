<script setup lang="ts">
/**
 * One filter in the row of `FilterChips`: a button that opens a menu with the values, each with how many it would give. When it is used, it is filled, says what is chosen, and has a cross. The menu
 * lies on top of the page, so that neither a panel nor a row that is moved sideways cuts it off. The browser closes it with Escape and with a click outside it.
 */
import { computed, nextTick, ref, useId, useTemplateRef } from "vue";
import type { Filter } from "@f1/sdk/vue";
import { chosenText } from "./filter-chips.ts";
import Icon from "./Icon.vue";

const { filter, chosen } = defineProps<{ filter: Filter; chosen: readonly string[] }>();
const emit = defineEmits<{ toggle: [value: string]; clear: [] }>();

const id = useId();
const button = useTemplateRef("button");
const menu = useTemplateRef("menu");
const text = computed(() => chosenText(filter, chosen));
const isUsed = computed(() => chosen.length > 0);
const isChosen = (value: string) => (isUsed.value ? chosen.includes(value) : value === filter.usual);
const isOpen = ref(false);

/** What is chosen is shown also when it gives nothing, or is gone, since the user could otherwise not see what hides the others. */
const values = computed(() => {
  const gone = chosen.filter((value) => !filter.values.some((each) => each.value === value)).map((value) => ({ value, name: value, hint: undefined, count: 0 }));
  return [...filter.values.filter(({ value, count }) => count !== 0 || isChosen(value)), ...gone];
});

/** In pixels. The menu opens above the chip when there is less room than this below it, and more above. */
const enoughRoom = 260;
const space = 5;
const place = ref<Record<string, string>>({});
function open({ newState }: ToggleEvent) {
  isOpen.value = newState === "open";
  if (!isOpen.value) return;
  const { left, top, bottom } = button.value!.getBoundingClientRect();
  const below = innerHeight - bottom - space;
  const isBelow = below >= enoughRoom || below >= top;
  place.value = {
    "--from-left": `${left}px`,
    "--room": `${(isBelow ? below : top) - 2 * space}px`,
    ...(isBelow ? { top: `${bottom + space}px`, bottom: "auto" } : { top: "auto", bottom: `${innerHeight - top + space}px` }),
  };
}

function choose(value: string, { detail }: MouseEvent) {
  emit("toggle", value);
  // The arrow keys go from one to the next, and are clicks without a mouse.
  if (!filter.several && detail > 0) menu.value!.hidePopover();
}
/** The cross disappears, so the keyboard continues at the chip. */
async function clear() {
  emit("clear");
  await nextTick();
  button.value?.focus();
}
</script>

<template>
  <span class="chip" :class="{ used: isUsed }" :data-filter="filter.title">
    <button ref="button" type="button" class="quiet open" :popovertarget="id" :title="text ? `${filter.title}: ${text}` : undefined"><span class="text">{{ filter.title }}<template v-if="text">: {{ text }}</template></span><span v-if="!isUsed" class="arrow"><Icon name="down" /></span></button>
    <button v-if="isUsed" type="button" class="quiet cross" :aria-label="`Clear ${filter.title}`" title="Clear" @click="clear"><Icon name="close" /></button>
    <div :id="id" ref="menu" popover class="menu" role="group" :aria-label="filter.title" :style="place" @beforetoggle="open($event as ToggleEvent)">
      <template v-if="isOpen">
        <label v-for="{ value, name, hint, count } in values" :key="value" :title="hint">
          <input :type="filter.several ? 'checkbox' : 'radio'" :name="id" :checked="isChosen(value)" @click="choose(value, $event)" />
          <span class="label">{{ name }}</span>
          <span v-if="count !== undefined" class="count">{{ count }}</span>
        </label>
      </template>
    </div>
  </span>
</template>

<style scoped>
.chip {
  border: 1px solid var(--f1-line);
  border-radius: 100vmax;
  box-sizing: border-box;
  display: inline-flex;
  flex: none;
  max-width: 100%;
  overflow: hidden;
}

.chip:hover {
  background: var(--f1-raised);
}

.used,
.used:hover {
  background: var(--f1-accent);
  border-color: transparent;
}

.open,
.cross {
  border: none;
  border-radius: 100vmax;
  color: var(--f1-quiet);
  min-height: min(var(--f1-control), 2.75rem);
}

.open {
  align-items: center;
  display: inline-flex;
  gap: var(--f1-step);
  min-width: 0;
  padding: 0 calc(var(--f1-step) * 2) 0 calc(var(--f1-step) * 3);
}

.open:hover:enabled,
.cross:hover:enabled {
  background: none;
}

.used .open,
.used .cross {
  color: var(--f1-on-accent);
}

.used .open {
  font-weight: 600;
  padding-right: 0;
}

.text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cross {
  flex: none;
  min-width: min(var(--f1-control), 2.75rem);
  padding: 0;
}

.menu {
  --width: 17rem;
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-card-radius);
  box-shadow: var(--f1-shadow-menu);
  box-sizing: border-box;
  color: var(--f1-text);
  inset: auto;
  left: max(0.5rem, min(var(--from-left), 100vw - var(--width) - 0.5rem));
  margin: 0;
  max-height: min(24rem, var(--room));
  max-width: calc(100vw - 1rem);
  overflow: auto;
  padding: calc(var(--f1-step) * 1.5);
  position: fixed;
  width: var(--width);
}

label {
  align-items: center;
  border-radius: calc(var(--f1-radius) / 2);
  cursor: pointer;
  display: grid;
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: auto minmax(0, 1fr) auto;
  min-height: var(--f1-control);
  padding: 0 calc(var(--f1-step) * 2);
}

label:hover {
  background: var(--f1-raised);
}

.label {
  overflow-wrap: anywhere;
}

.count {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}
</style>
