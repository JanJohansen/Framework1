/**
 * Everything about the selected object that its page shows, and what the user can do with it. The page makes it once, and all parts of the
 * object find it with `useShownObject`, however deep they are, also inside what a plugin has made around them.
 *
 * The object is followed while it is selected, with its events and on-demand outputs, and the debug ports while their part is open. All of it ends
 * with the page of the object, and the owner then stops sending what nobody else needs.
 */
import { computed, inject, markRaw, onScopeDispose, provide, proxyRefs, reactive, ref, shallowRef, watch, type InjectionKey, type ShallowUnwrapRef } from "vue";
import { appFrom, labelOf, levelOfCall, type Described, type LiveObject, type OutputState, type Subscription } from "@f1/sdk";
import { useAccess, useF1 } from "@f1/sdk/vue";
import { endsOf, factsOf, linksTo, type LinkGroup } from "./links.ts";
import { errorsOf, isDebugName, latestEventCount, outputsByPortType, portsOf, presentFirst, type FollowedPort } from "./object-details.ts";
import { summaryOf, type ObjectRow } from "./objects.ts";
import { callControlsOf, inputControlsOf, type CallPanel, type InputRow } from "./port-controls.ts";

/** `control` is what can be controlled and measured, and `about` is everything else. The panel of another plugin has a tab for each. */
export type ObjectPartName = "control" | "about";

/** Where the user can go from the object. */
export interface WaysFromObject {
  select(id: string): void;
  showAll(group: LinkGroup): void;
  showInArchitecture(): void;
  /** Opens the history of an output. */
  showHistory(output: string): void;
}

type Made = ReturnType<typeof makeShownObject>;
/** `object` is only missing before it has been loaded, and when there is none, and then no part of it is shown. */
export type ShownObject = ShallowUnwrapRef<Omit<Made, "object">> & { readonly object: LiveObject };

const shownObjectKey: InjectionKey<ShownObject> = Symbol("shown object");

/** For a part of the object. */
export function useShownObject(): ShownObject {
  return inject(shownObjectKey)!;
}

/** For the page of the object, whose rows of all objects are what the links are worked out from. Call it in `setup`. */
export function provideShownObject(id: string, part: ObjectPartName | undefined, rows: () => readonly ObjectRow[], ways: WaysFromObject): ShallowUnwrapRef<Made> {
  const made = proxyRefs(makeShownObject(id, part, rows, ways));
  provide(shownObjectKey, made as unknown as ShownObject);
  return made;
}

function makeShownObject(id: string, part: ObjectPartName | undefined, rows: () => readonly ObjectRow[], ways: WaysFromObject) {
  const f1 = useF1();
  const app = appFrom(f1);
  const subscription = f1.subscribe(id) as Subscription<LiveObject | undefined>;
  const isLoaded = ref(false);
  subscription.ready.then(() => (isLoaded.value = true));
  const described = shallowRef<Described>();
  /** Whether it is known what the types say, or that they cannot be asked. The tabs of the object follow from it, so none of them is shown before. */
  const isDescribed = ref(false);
  const object = computed(() => subscription.data);
  // Again when the object appears, and when it is announced in another way, such as by a new version of its plugin.
  watch(
    () => JSON.stringify([object.value?.type, object.value?.definition, object.value?.online]),
    async (_now, _before, onCleanup) => {
      let isLatest = true;
      onCleanup(() => (isLatest = false));
      // Such as for an object that has just appeared. One that is described already goes on showing that until there is something newer.
      if (described.value === undefined) isDescribed.value = false;
      const result = await f1.describe(id).catch(() => undefined);
      if (!isLatest) return;
      if (result) described.value = result;
      isDescribed.value = true;
    },
    { immediate: true },
  );
  const ports = computed(() => portsOf(described.value, object.value));
  const outputs = computed(() => outputsByPortType(ports.value.outputs));
  const access = useAccess(f1);
  /** The inputs that can be set, and the calls that can be run. Debug ports are read only, so they are left out. */
  const inputs = computed(() => {
    const streams = new Map(ports.value.inputs.flatMap(({ name, streamText }) => (streamText === undefined ? [] : [[name, streamText]])));
    return presentFirst(
      inputControlsOf(
        // In the order of the rows, which is that of the outputs.
        Object.fromEntries(ports.value.inputs.flatMap(({ name }) => (described.value?.inputs[name] ? [[name, described.value.inputs[name]]] : []))),
        object.value?.inputs ?? {},
        object.value?.outputs,
      ).map((input): InputRow => (streams.has(input.name) ? { ...input, isPresent: true, streamText: streams.get(input.name)! } : input)),
    );
  });
  const calls = computed(() =>
    presentFirst(
      Object.entries(described.value?.calls ?? {})
        .filter(([name]) => !isDebugName(name))
        .map(([name, definition]): CallPanel => ({
          name,
          label: definition.name ?? labelOf(name),
          description: definition.description,
          group: definition.group,
          isPresent: object.value?.calls?.[name] !== undefined,
          controls: callControlsOf(definition),
        })),
    ),
  );

  /** The rows by ID, which is what the links check for objects that exist. */
  const rowsById = computed(() => new Map(rows().map((row) => [row.id, row])));
  /** Its tags, types and owner, which lead to other objects, and the objects that lead to it. An object that has no row yet has none. */
  const self = computed(() => rowsById.value.get(id));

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
    subscription.onEvent(({ data, ts }) => {
      following.events.unshift({ data, ts });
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

  const errors = computed(() => (object.value ? errorsOf(object.value) : []));

  return {
    id,
    /** Which part of the object is shown. The whole of it when it is left out. */
    part,
    object,
    isLoaded,
    isDescribed,
    /** What it is for: its own description, or that of its type. */
    description: computed(() => object.value?.description || described.value?.description),
    /** All outputs, also `error` and those that are not there right now. */
    allOutputs: computed(() => ports.value.outputs),
    inputs,
    calls,
    outputs: computed(() => outputs.value.values),
    events: computed(() => outputs.value.events),
    debug: computed(() => ports.value.debug),
    isDebugOpen,
    followed,
    errors,
    /** Whether this browser can change the configuration, the user tags and the recording. */
    canChange: computed(() => access.allows(object.value, "change")),
    /** Why its inputs cannot be set and its calls not be made, if that is so. */
    whyNotUsed: computed(() => access.whyNotUsed(object.value)),
    /** Whether this browser may make the call. */
    mayCall: (name: string) => access.allows(object.value, levelOfCall(described.value?.calls[name])),
    hasConfiguration: computed(() => Object.keys(described.value?.config ?? {}).length > 0),
    /** They are kept apart from the owner's tags, and changing them needs the access level Change. */
    userTags: computed(() => object.value?.userTags ?? {}),
    /** Sends the user tags that have changed, as one patch. `null` removes a tag. */
    changeUserTags: (changed: Record<string, string[] | null>) => f1.patch(id, { userTags: changed }),
    /** What it is and where, in a few words. */
    summary: computed(() => (self.value ? summaryOf(self.value, app.groupBy) : "")),
    facts: computed(() => (self.value === undefined ? [] : [...endsOf(object.value ?? {}, rowsById.value), ...factsOf(self.value, rowsById.value)])),
    linkGroups: computed<LinkGroup[]>(() => (self.value === undefined ? [] : linksTo(self.value, rows()))),
    nameOf: (linked: string) => rowsById.value.get(linked)?.name ?? linked,
    /** Sends one input, which the owner receives and may refuse. */
    setInput: (name: string, value: unknown) => f1.patch(id, { inputs: { [name]: { value } } }),
    /** Runs a call, and gives the owner's answer: its result, or an error. */
    runCall: (name: string, given: Record<string, unknown>) => f1.call(`${id}:calls.${name}`, given),
    /** The call that is running, so that no other is started meanwhile. */
    runningCall: ref(""),
    ...ways,
  };
}
