import { computed, onScopeDispose, shallowReactive, watchEffect } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { isUnderWay, longestWait, progressOf, type LampRequest, type Wish } from "./lamp-request.ts";
import type { Lamp } from "./lamp.ts";

/**
 * The latest that this page has asked each lamp for, by its ID, for as long as it is under way. A lamp can be shown in several places at the same
 * time, such as in the list and in the panel, and all of them say the same.
 */
const requests = shallowReactive(new Map<string, LampRequest>());

/** Why F1 did not accept the latest request to a lamp. The lamp knows nothing about it, so only this page can show it. */
const refusals = shallowReactive(new Map<string, { text: string; request: LampRequest }>());

/** The latest request to each lamp, also when it is not under way any more. */
const latest = new Map<string, LampRequest>();

/**
 * What a component needs in order to show and switch a lamp: how it is, what can be asked for, what is under way, and what is wrong.
 * `lamp` gives the lamp as it is now. Call it in `setup`.
 */
export function useLamp(lamp: () => Lamp) {
  const f1 = useF1();

  /** Without a connection or an owner, nobody could carry anything out. */
  const canAsk = computed(() => f1.connection === "connected" && lamp().online);
  const request = computed(() => requests.get(lamp().id));
  // For good, since the lamp can be turned off at the wall right after it was turned on here.
  watchEffect(() => {
    if (request.value && !isUnderWay(request.value, lamp().outputs, Date.now())) requests.delete(lamp().id);
  });

  let asked: LampRequest | undefined;
  // What was refused is of no interest any more when the place where it was asked for is gone.
  onScopeDispose(() => {
    for (const [id, { request }] of refusals) if (request === asked) refusals.delete(id);
  });

  return {
    /** A lamp does not have to say whether it is on. That must not look as if it were off. */
    state: computed(() => {
      const on = lamp().outputs.on?.value;
      return on === true ? "on" : on === false ? "off" : "unknown";
    }),
    /** In %, if the lamp says so. */
    brightness: computed(() => {
      const value = lamp().outputs.brightness?.value;
      return typeof value === "number" ? Math.round(value) : undefined;
    }),
    canSwitch: computed(() => canAsk.value && lamp().inputs.on !== undefined),
    canDim: computed(() => canAsk.value && lamp().inputs.brightness !== undefined),
    request,
    progress: computed(() => request.value && progressOf(request.value)),
    errors: computed(() => {
      const refusal = refusals.get(lamp().id);
      return [...(lamp().outputs.error?.value ?? []), ...(refusal ? [refusal.text] : [])];
    }),

    /** The lamp itself decides what comes of it, and the outputs show it. */
    async ask(wish: Wish) {
      const { id, outputs } = lamp();
      const request: LampRequest = { ...wish, errorBefore: outputs.error?.ts, askedAt: Date.now() };
      asked = request;
      latest.set(id, request);
      requests.set(id, request);
      refusals.delete(id);
      setTimeout(() => requests.get(id) === request && requests.delete(id), longestWait);
      try {
        await f1.patch(id, { inputs: wish.brightness === undefined ? { on: { value: wish.on } } : { brightness: { value: wish.brightness } } });
      } catch (error) {
        // Something else can have been asked for in the meantime.
        if (latest.get(id) !== request) return;
        requests.delete(id);
        refusals.set(id, { text: error instanceof Error ? error.message : String(error), request });
      }
    },
  };
}
