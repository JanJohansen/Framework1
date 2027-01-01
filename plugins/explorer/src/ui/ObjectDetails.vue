<script setup lang="ts">
/**
 * The page of the selected object. A plugin can have made a look for one of its types, and then the user can choose between that and the generic
 * one. The way back, the choice itself and the history of an output are always the same.
 *
 * The view gives each selection a new copy of this component, so that all that is followed ends when another object is selected.
 */
import { computed, ref } from "vue";
import { ObjectTemplate } from "@f1/explorer-sdk";
import { labelOf } from "@f1/sdk";
import { ProgressText, looksFor, useFills } from "@f1/sdk/vue";
import { provideBuildingBlocks } from "./building-blocks/index.ts";
import type { HistoryPlace } from "./history.ts";
import HistoryWindow from "./HistoryWindow.vue";
import type { LinkGroup } from "./links.ts";
import LookChoice from "./LookChoice.vue";
import { chooseLook, lookFor } from "./chosen-looks.ts";
import type { ObjectRow } from "./objects.ts";
import ObjectLayout from "./ObjectLayout.vue";
import { provideShownObject, type ObjectPartName } from "./use-shown-object.ts";

const { id, rows, history, isInside = false, part } = defineProps<{
  id: string;
  /** The rows of all objects, which the links are worked out from. */
  rows: readonly ObjectRow[];
  history?: HistoryPlace;
  /** Whether it is a part of another plugin, where there is no list to go back to. */
  isInside?: boolean;
  /** Only a part of the object, for a panel that has tabs of its own. */
  part?: ObjectPartName;
}>();
const emit = defineEmits<{ changeHistory: [place: HistoryPlace | undefined]; select: [id: string]; showAll: [group: LinkGroup]; showInArchitecture: [id: string]; back: [] }>();
const shown = provideShownObject(id, part, () => rows, {
  select: (selected) => emit("select", selected),
  showAll: (group) => emit("showAll", group),
  showInArchitecture: () => emit("showInArchitecture", id),
  showHistory: (port) => emit("changeHistory", { port, range: "day" }),
});

provideBuildingBlocks();
const fills = useFills(ObjectTemplate);
const types = computed(() => shown.object?.type ?? []);
/** A look is about the ports. One that uses no template would otherwise also be there instead of everything else about the object. */
const uis = computed(() => (part === "about" ? [] : looksFor(types.value, id.slice(0, id.indexOf("/")), fills.value)));
const chosen = computed(() => lookFor(types.value, uis.value));
/** Why a look could not be shown, by its key. Choosing it again is another attempt. */
const problems = ref<Record<string, string>>({});
const problem = computed(() => chosen.value && problems.value[chosen.value.key]);

function choose(key: string) {
  delete problems.value[key];
  chooseLook(types.value, key);
}

/** The output whose history is open. There can be history of one that the object no longer has. */
const historyPort = computed(() => {
  if (!history || !shown.isLoaded || !shown.isDescribed) return undefined;
  return shown.allOutputs.find(({ name }) => name === history.port) ?? { name: history.port, label: labelOf(history.port), isEvent: false };
});
</script>

<template>
  <article class="object">
    <button v-if="!isInside" type="button" class="quiet back" @click="emit('back')">← Objects</button>
    <p v-if="!shown.isLoaded || (shown.object && !shown.isDescribed)"><ProgressText text="Loading" /></p>
    <p v-else-if="shown.object === undefined">There is no object with the ID “{{ id }}” right now. It is filled in by itself when it appears.</p>
    <template v-else>
      <LookChoice v-if="uis.length > 0" :uis="uis" :chosen="chosen" :problem="problem" @choose="choose" />
      <component :is="chosen.component" v-if="chosen && problem === undefined" :id="id" :key="chosen.key" @failed="(reason: string) => (problems[chosen!.key] = reason)" />
      <ObjectLayout v-else />
    </template>
    <HistoryWindow
      v-if="history && historyPort"
      :id="id"
      :key="history.port"
      :object-name="shown.object?.name ?? shown.nameOf(id)"
      :port="historyPort"
      :place="history"
      :types="shown.object?.type ?? []"
      :choices="shown.object?.recording ?? {}"
      :can-change="shown.canChange"
      @change="(place) => emit('changeHistory', place)"
      @close="emit('changeHistory', undefined)"
      @show-policy="(policy) => emit('select', policy)"
    />
  </article>
</template>

<style scoped>
/* The cards need to know how much room the object has, which is not that of the screen. */
.object {
  container: object / inline-size;
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 4);
  margin: 0 auto;
  max-width: 78rem;
  overflow-wrap: anywhere;
  /* A container has no width of its own, so it would be as narrow as possible in a grid. */
  width: 100%;
}

p {
  margin: 0;
}

/* Only on a phone, where the list and the object are not seen at the same time. */
.back {
  align-self: flex-start;
  color: var(--f1-accent);
  display: none;
  margin-bottom: calc(var(--f1-step) * -2);
  padding-inline: 0;
}

@media (max-width: 700px) {
  .back {
    display: block;
  }
}
</style>
