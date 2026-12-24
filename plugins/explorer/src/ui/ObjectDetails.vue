<script setup lang="ts">
/**
 * The selected object: its name, whether it is online, its description, what else is known of it, its errors and configuration, and every
 * output, input and call with what it has now.
 * Only an administrator can change the configuration, here. The object is followed while it is selected, with its events
 * and on-demand outputs, and the debug ports while their part is open. The view gives each selection a new copy of this component, so that
 * all of it ends when another object is selected, and the owner then stops sending what nobody else needs.
 */
import { computed, markRaw, onScopeDispose, reactive, ref, shallowRef, watch } from "vue";
import type { Described, LiveObject, OutputState, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import HistoryWindow from "./HistoryWindow.vue";
import ObjectHeader from "./ObjectHeader.vue";
import ObjectLinks from "./ObjectLinks.vue";
import ObjectPart from "./ObjectPart.vue";
import ObjectPorts from "./ObjectPorts.vue";
import PortList from "./PortList.vue";
import UsedBy from "./UsedBy.vue";
import UserTagEditor from "./UserTagEditor.vue";
import { errorsOf, isDebugName, labelOf, latestEventCount, messageOf, outputsByPortType, portsOf, presentFirst, type FollowedPort } from "./object-details.ts";
import { configRowsOf } from "./configuration.ts";
import { callControlsOf, inputControlsOf, type CallPanel } from "./port-controls.ts";
import ConfigurationEditor from "./ConfigurationEditor.vue";
import { factsOf, linksTo, type LinkGroup } from "./links.ts";
import type { HistoryPlace } from "./history.ts";
import type { ObjectRow } from "./objects.ts";

/** The rows of all objects are what the links are worked out from. */
const { id, rows, history } = defineProps<{ id: string; rows: readonly ObjectRow[]; history?: HistoryPlace }>();
const emit = defineEmits<{ changeHistory: [place: HistoryPlace | undefined]; select: [id: string]; showAll: [group: LinkGroup]; showInArchitecture: [id: string]; back: [] }>();
const f1 = useF1();
const object = f1.subscribe(id) as Subscription<LiveObject | undefined>;
const isLoaded = ref(false);
object.ready.then(() => (isLoaded.value = true));
const described = shallowRef<Described>();
// What the types say. An object that does not exist has nothing described, and the page says so from the subscription.
const isDescribed = ref(false);
f1.describe(id)
  .then(
    (result) => (described.value = result),
    () => {},
  )
  .then(() => (isDescribed.value = true));

const live = computed(() => object.data);
const ports = computed(() => portsOf(described.value, live.value));
const outputs = computed(() => outputsByPortType(ports.value.outputs));
/** The output whose history is open. There can be history of one that the object no longer has. */
const historyPort = computed(() => {
  if (!history || !isLoaded.value || !isDescribed.value) return undefined;
  return ports.value.outputs.find(({ name }) => name === history.port) ?? { name: history.port, label: labelOf(history.port), isEvent: false };
});
const errors = computed(() => (live.value ? errorsOf(live.value) : []));
/** This browser's own client, which says whether it is an administrator. The hub checks the same thing before it changes the configuration. */
const me = markRaw(f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>);
onScopeDispose(() => me.cancel());
const canChange = computed(() => me.data?.outputs?.administrator?.value === true);
/** The configuration fields that the types and the object describe, as rows for the editor. */
const configRows = computed(() => configRowsOf(described.value?.config ?? {}, live.value?.config));
const saveFailure = ref("");
/** The user tags of the object, which are kept apart from the owner's tags and are changed only by an administrator. */
const userTags = computed(() => live.value?.userTags ?? {});
/** The inputs that anybody can set, and the calls that anybody can run. Debug ports are read only, so they are left out. */
const inputControls = computed(() =>
  presentFirst(
    inputControlsOf(
      // In the order of the rows, which is that of the outputs.
      Object.fromEntries(ports.value.inputs.flatMap(({ name }) => (described.value?.inputs[name] ? [[name, described.value.inputs[name]]] : []))),
      live.value?.inputs ?? {},
      live.value?.outputs,
    ),
  ),
);
const callPanels = computed(() =>
  presentFirst(
    Object.entries(described.value?.calls ?? {})
      .filter(([name]) => !isDebugName(name))
      .map(([name, definition]): CallPanel => ({
        name,
        label: definition.name ?? labelOf(name),
        description: definition.description,
        isPresent: live.value?.calls?.[name] !== undefined,
        controls: callControlsOf(definition),
      })),
  ),
);

/** Sends one input, which the owner receives and may refuse. */
async function setInput(name: string, value: unknown) {
  await f1.patch(id, { inputs: { [name]: { value } } });
}

/** Runs a call, and gives the owner's answer: its result, or an error. */
function runCall(name: string, given: Record<string, unknown>): Promise<unknown> {
  return f1.call(`${id}:calls.${name}`, given);
}

/** Sends the user tags that have changed, as one patch. `null` removes a tag. */
async function changeUserTags(changed: Record<string, string[] | null>) {
  await f1.patch(id, { userTags: changed });
}

/** Saves the changed values as one change of the configuration. A refusal is shown next to the editor. */
async function saveConfiguration(changes: Record<string, unknown>) {
  saveFailure.value = "";
  try {
    await f1.patch(id, { config: changes });
  } catch (error) {
    saveFailure.value = messageOf(error);
  }
}

/** The rows by ID, which is what the links check for objects that exist. */
const rowsById = computed(() => new Map(rows.map((row) => [row.id, row])));
/** Its tags, types and owner, which lead to other objects, and the objects that lead to it. An object that has no row yet has none. */
const self = computed(() => rowsById.value.get(id));
const facts = computed(() => (self.value === undefined ? [] : factsOf(self.value, rowsById.value)));
const linkGroups = computed<LinkGroup[]>(() => (self.value === undefined ? [] : linksTo(self.value, rows)));
const linkCount = computed(() => linkGroups.value.reduce((sum, { ids }) => sum + ids.length, 0));
const nameOf = (linked: string) => rowsById.value.get(linked)?.name ?? linked;

/**
 * What is followed, by the name of the output. Each one is its own subscription to the output's address, which is what makes F1
 * start an event or an on-demand value; the whole object does not start them. The subscriptions are marked raw, since they are
 * only used through their methods.
 */
const followed = reactive(new Map<string, FollowedPort>());

/** Starts following an output. Its events are kept up to the latest ones, and its value is kept as it changes. */
function follow(name: string) {
  if (followed.has(name)) return;
  const subscription = markRaw(f1.subscribe(`${id}:outputs.${name}`) as Subscription<OutputState>);
  const following = reactive<FollowedPort>({ subscription, state: subscription.data, events: [], lost: 0 });
  followed.set(name, following);
  subscription.onChange((state) => (following.state = state));
  subscription.onEvent(({ data, ts, from }) => {
    following.events.unshift({ data, ts, from });
    if (following.events.length > latestEventCount) following.events.splice(latestEventCount);
  });
  subscription.onLost((count) => (following.lost += count));
}

/** Stops following an output, which ends the subscription that makes F1 send it. */
function stop(name: string) {
  followed.get(name)?.subscription.cancel();
  followed.delete(name);
}

/** The debug ports are followed only while their part is open, since they are for a developer and can cost the owner something. */
const isDebugOpen = ref(false);
/** What is followed now. An on-demand value that the object does not have cannot be, until the object has it again. */
const toFollow = computed(() => [...ports.value.outputs, ...(isDebugOpen.value ? ports.value.debug : [])].filter(({ isFollowable, isPresent }) => isFollowable && isPresent).map(({ name }) => name));
watch(
  // The names, since the ports are made anew each time a value changes.
  () => JSON.stringify(toFollow.value),
  () => {
    for (const name of [...followed.keys()]) if (!toFollow.value.includes(name)) stop(name);
    toFollow.value.forEach(follow);
  },
  { immediate: true },
);

onScopeDispose(() => [...followed.keys()].forEach(stop));
</script>

<template>
  <article class="object">
    <button type="button" class="quiet back" @click="emit('back')">← Objects</button>
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="live === undefined">There is no object with the ID “{{ id }}” right now. It is filled in by itself when it appears.</p>
    <template v-else>
      <ObjectHeader :object="live" :facts="facts" :errors="errors" @select="(selected) => emit('select', selected)" @show-in-architecture="emit('showInArchitecture', live.id)" />
      <ObjectPorts :inputs="inputControls" :calls="callPanels" :outputs="outputs.values" :events="outputs.events" :followed="followed" :dimmed="!live.online" :set-input="setInput" :run-call="runCall" @show-history="(port) => emit('changeHistory', { port, range: 'day' })" />
      <ObjectPart v-if="linkGroups.length > 0" title="Links to it" :count="linkCount">
        <ObjectLinks :groups="linkGroups" :name-of="nameOf" @select="(selected) => emit('select', selected)" @show-all="(group) => emit('showAll', group)" />
      </ObjectPart>
      <ObjectPart v-slot="{ isOpen }" title="Subscribers">
        <UsedBy v-if="isOpen" :id="id" :name-of="nameOf" />
      </ObjectPart>
      <ObjectPart v-if="canChange || Object.keys(userTags).length > 0" title="User tags" :count="Object.keys(userTags).length">
        <UserTagEditor :user-tags="userTags" :can-change="canChange" :change="changeUserTags" />
      </ObjectPart>
      <ObjectPart v-if="configRows.length > 0" title="Configuration">
        <ConfigurationEditor :rows="configRows" :can-change="canChange" :failure="saveFailure" @save="saveConfiguration" />
      </ObjectPart>
      <ObjectPart v-if="ports.debug.length > 0" v-model:open="isDebugOpen" class="debug" title="Debug">
        <PortList :ports="ports.debug" :dimmed="!live.online" :followed="followed" is-debug />
      </ObjectPart>
    </template>
    <HistoryWindow
      v-if="history && historyPort"
      :id="id"
      :key="history.port"
      :object-name="live?.name ?? nameOf(id)"
      :port="historyPort"
      :place="history"
      :choices="live?.recording ?? {}"
      :can-change="canChange"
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
  gap: 1rem;
  margin: 0 auto;
  max-width: 78rem;
  overflow-wrap: anywhere;
}

p {
  margin: 0;
}

/* Only on a phone, where the list and the object are not seen at the same time. */
.back {
  align-self: flex-start;
  color: var(--f1-accent);
  display: none;
  margin-bottom: -0.5rem;
  padding-inline: 0;
}

@media (max-width: 700px) {
  .back {
    display: block;
  }
}
</style>
