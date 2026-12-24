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
import ObjectPorts from "./ObjectPorts.vue";
import PortList from "./PortList.vue";
import UsedBy from "./UsedBy.vue";
import { errorsOf, isDebugName, labelOf, latestEventCount, outputsByPortType, portsOf, presentFirst, type FollowedPort } from "./object-details.ts";
import { configRowsOf } from "./configuration.ts";
import { userTagAfterAdding, userTagAfterRemoving } from "./user-tags.ts";
import { callControlsOf, inputControlsOf, type CallPanel } from "./port-controls.ts";
import ConfigurationEditor from "./ConfigurationEditor.vue";
import { factsOf, linksTo, shownLinkCount, type LinkGroup } from "./links.ts";
import type { ObjectRow } from "./objects.ts";

/** The rows of all objects are what the links are worked out from. */
const { id, rows } = defineProps<{ id: string; rows: readonly ObjectRow[] }>();
const emit = defineEmits<{ select: [id: string]; showAll: [group: LinkGroup]; showInArchitecture: [id: string]; back: [] }>();
const f1 = useF1();
const object = f1.subscribe(id) as Subscription<LiveObject | undefined>;
const isLoaded = ref(false);
object.ready.then(() => (isLoaded.value = true));
const described = shallowRef<Described>();
// What the types say. An object that does not exist has nothing described, and the panel says so from the subscription.
f1.describe(id).then(
  (result) => (described.value = result),
  () => {},
);

const live = computed(() => object.data);
const ports = computed(() => portsOf(described.value, live.value));
const outputs = computed(() => outputsByPortType(ports.value.outputs));
const errors = computed(() => (live.value ? errorsOf(live.value) : []));
/** This browser's own client, which says whether it is an administrator. The hub checks the same thing before it changes the configuration. */
const me = markRaw(f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>);
onScopeDispose(() => me.cancel());
const canChange = computed(() => me.data?.outputs?.administrator?.value === true);
/** The configuration fields that the types and the object describe, as rows for the editor. */
const configRows = computed(() => configRowsOf(described.value?.config ?? {}, live.value?.config));
const saveFailure = ref("");
/** The user tags of the object, which are kept apart from the owner's tags and are changed only by an administrator. */
const userTags = computed(() => Object.entries(live.value?.userTags ?? {}));
/** The inputs that anybody can set, and the calls that anybody can run. Debug ports are read only, so they are left out. */
const inputControls = computed(() =>
  presentFirst(inputControlsOf(Object.fromEntries(Object.entries(described.value?.inputs ?? {}).filter(([name]) => !isDebugName(name))), live.value?.inputs ?? {}, live.value?.outputs)),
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
const newUserTag = reactive({ name: "", value: "" });
const userTagFailure = ref("");

/** Sends the user tags that changed, as one patch. `null` removes a tag. */
async function changeUserTags(changed: Record<string, string[] | null>) {
  userTagFailure.value = "";
  try {
    await f1.patch(id, { userTags: changed });
  } catch (error) {
    userTagFailure.value = error instanceof Error ? error.message : String(error);
  }
}

async function addUserTag() {
  const list = userTagAfterAdding(live.value?.userTags ?? {}, newUserTag.name, newUserTag.value);
  if (list === undefined) return;
  await changeUserTags({ [newUserTag.name.trim()]: list });
  newUserTag.value = "";
}

async function removeUserTag(name: string, value: string) {
  const list = userTagAfterRemoving(live.value?.userTags ?? {}, name, value);
  if (list !== undefined) await changeUserTags({ [name]: list });
}

/** Saves the changed values as one change of the configuration. A refusal is shown next to the editor. */
async function saveConfiguration(changes: Record<string, unknown>) {
  saveFailure.value = "";
  try {
    await f1.patch(id, { config: changes });
  } catch (error) {
    saveFailure.value = error instanceof Error ? error.message : String(error);
  }
}

/** The rows by ID, which is what the links check for objects that exist. */
const rowsById = computed(() => new Map(rows.map((row) => [row.id, row])));
/** Its tags, types and owner, which lead to other objects, and the objects that lead to it. An object that has no row yet has none. */
const self = computed(() => rowsById.value.get(id));
const facts = computed(() => (self.value === undefined ? [] : factsOf(self.value, rowsById.value)));
const linkGroups = computed<LinkGroup[]>(() => (self.value === undefined ? [] : linksTo(self.value, rows)));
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
      <header>
        <div class="title">
          <h2>{{ live.name ?? live.id }}</h2>
          <span class="online" :class="{ offline: !live.online }">{{ live.online ? "Online" : "Offline" }}</span>
          <button type="button" class="quiet architecture-link" title="Show in Architecture" aria-label="Show in Architecture" @click="emit('showInArchitecture', live.id)">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="15" y="3" width="6" height="6" rx="1" /><rect x="9" y="15" width="6" height="6" rx="1" /><path d="M6 9v3h12V9M12 12v3" /></svg>
          </button>
        </div>
        <p v-if="live.description" class="description">{{ live.description }}</p>
        <dl class="facts" aria-label="Facts">
          <div v-for="fact in facts" :key="fact.title">
            <dt>{{ fact.title }}</dt>
            <dd>
              <template v-for="value in fact.values" :key="value.text">
                <button v-if="value.id !== undefined" type="button" class="link" @click="emit('select', value.id)">{{ value.text }}</button>
                <span v-else>{{ value.text }}</span>
              </template>
            </dd>
          </div>
          <div>
            <dt>ID</dt>
            <dd><code>{{ live.id }}</code></dd>
          </div>
        </dl>
        <p v-if="!live.online" class="notice" role="status">The object is offline, so its values may be outdated.</p>
      </header>
      <section v-if="errors.length > 0" aria-label="Errors" class="errors">
        <h3>Errors</h3>
        <ul>
          <li v-for="error in errors" :key="error">{{ error }}</li>
        </ul>
      </section>
      <ObjectPorts :inputs="inputControls" :calls="callPanels" :outputs="outputs.values" :events="outputs.events" :followed="followed" :dimmed="!live.online" :set-input="setInput" :run-call="runCall" />
      <details class="more">
        <summary>Details</summary>
        <section v-if="linkGroups.length > 0" aria-label="Links" class="links">
          <h3>Links</h3>
          <div v-for="group in linkGroups" :key="group.title" class="group">
            <span class="group-title">{{ group.title }}</span>
            <ul>
              <li v-for="linked in group.ids.slice(0, shownLinkCount)" :key="linked">
                <button type="button" class="quiet" @click="emit('select', linked)">{{ nameOf(linked) }}</button>
              </li>
            </ul>
            <p v-if="group.ids.length > shownLinkCount">
              <button type="button" class="quiet" @click="emit('showAll', group)">Show all {{ group.ids.length }} in the list</button>
            </p>
          </div>
        </section>
        <UsedBy :id="id" :name-of="nameOf" />
      </details>
      <details v-if="canChange || userTags.length > 0" class="more" aria-label="User tags">
        <summary>User tags ({{ userTags.length }})</summary>
        <dl v-if="userTags.length > 0">
          <template v-for="[name, values] in userTags" :key="name">
            <dt>{{ name }}</dt>
            <dd>
              <span v-for="value in values" :key="value" class="user-tag">
                {{ value }}
                <button v-if="canChange" type="button" class="quiet" :aria-label="`Remove ${name} ${value}`" @click="removeUserTag(name, value)">remove</button>
              </span>
            </dd>
          </template>
        </dl>
        <form v-if="canChange" class="add-user-tag" @submit.prevent="addUserTag">
          <input v-model="newUserTag.name" aria-label="Tag name" placeholder="name, such as zone" />
          <input v-model="newUserTag.value" aria-label="Tag value" placeholder="value, such as upstairs" />
          <button type="submit">Add user tag</button>
        </form>
        <p v-if="userTagFailure" class="problem" role="alert">{{ userTagFailure }}</p>
      </details>
      <details v-if="configRows.length > 0" class="more" aria-label="Configuration">
        <summary>Configuration</summary>
        <ConfigurationEditor :rows="configRows" :can-change="canChange" :failure="saveFailure" @save="saveConfiguration" />
      </details>
      <details v-if="ports.debug.length > 0" class="more debug" @toggle="isDebugOpen = ($event.target as HTMLDetailsElement).open">
        <summary>Debug</summary>
        <PortList :ports="ports.debug" :dimmed="!live.online" :followed="followed" is-debug />
      </details>
    </template>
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

/* Only on a phone, where the list and the object are not seen at the same time. */
.back {
  align-self: flex-start;
  color: var(--f1-accent);
  display: none;
  padding-inline: 0;
}

@media (max-width: 700px) {
  .back {
    display: block;
  }
}

header {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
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

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.8rem;
  margin-top: 0.5rem;
}

.facts dt {
  font-size: 0.8rem;
}

.facts dd {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.8rem;
}

.facts code {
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

/* Large enough for a finger, without moving the lines apart. */
@media (max-width: 700px), (pointer: coarse) {
  .link {
    margin-block: -0.75rem;
    min-width: var(--f1-control);
    padding-block: 0.75rem;
  }
}

.link:hover {
  background: none;
  text-decoration: underline;
}

.architecture-link:focus-visible {
  outline: 2px solid var(--f1-accent);
  outline-offset: 2px;
}

.architecture-link {
  align-items: center;
  display: flex;
  flex: none;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0.25rem;
}

h3 {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  margin: 0 0 0.35rem;
  text-transform: uppercase;
}

/* A link group is one line: its title, then its links after it, indented under the Links headline. */
.group {
  align-items: baseline;
  column-gap: 0.6rem;
  display: flex;
  flex-wrap: wrap;
  padding-left: 0.75rem;
}

.group-title {
  color: var(--f1-quiet);
}

.group ul {
  column-gap: 0.6rem;
  display: flex;
  flex-wrap: wrap;
  list-style: none;
  padding: 0;
}

.group > p {
  flex-basis: 100%;
  margin: 0;
}

p,
dl,
ul {
  margin: 0;
}

.description {
  color: var(--f1-quiet);
  display: block;
}

.notice {
  color: var(--f1-warning);
}

.errors li {
  color: var(--f1-warning);
}

/* The parts that are closed until they are opened are not in capitals, so that the main parts stand out. */
.more {
  border-top: 1px solid var(--f1-border);
  padding-top: 0.5rem;
}

.more > summary {
  cursor: pointer;
  font-size: 0.9rem;
}

.more[open] > summary {
  margin-bottom: 0.5rem;
}

.more > :not(summary) {
  margin-top: 0.5rem;
}

dl {
  display: grid;
  gap: 0.2rem 0.75rem;
  grid-template-columns: max-content minmax(0, 1fr);
}

dt {
  color: var(--f1-quiet);
}

dd {
  margin: 0;
}

.links ul {
  list-style: none;
  padding: 0;
}

.group h4 {
  color: var(--f1-quiet);
}
</style>
