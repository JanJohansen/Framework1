import { addressOfOutput, applyPatch, isOlder, isRecord, replacingPatch, type LiveObject, type OutputDefinition, type PlainRecord } from "@f1/protocol";

/**
 * What the hub has asked the owners of objects to send. Most values are already in the Core DB, so an
 * owner is asked only for events and on-demand states, and once however many clients subscribe.
 *
 * The hub calls `review` whenever the subscriptions to an object or the object itself may have changed,
 * and this decides what to ask for and what to cancel. It also holds the latest value of each on-demand
 * state, for as long as the owner is asked for it.
 */
export interface OwnerRequests<Owner> {
  /** The owner has announced the object, and is the one to ask from now on. */
  announced(id: string, owner: Owner): void;
  /** The connection that owns the object. `undefined` while the owner is not connected, or has not announced it again yet. */
  ownerOf(id: string): Owner | undefined;
  /** The object is gone, and so is its owner until it is announced again. */
  removed(id: string): void;
  /** Asks for the outputs that are wanted, and cancels those that no longer are. `described` is what types say about them. */
  review(id: string, wanted: ReadonlySet<string>, object: LiveObject | undefined, described: DescribedOutputs): Promise<void>;
  /** Calls `answer` when the owner has answered, or at once if there is nothing to wait for. */
  whenAnswered(id: string, output: string | undefined, answer: () => Promise<void>): Promise<void>;
  /** The output that a request was about. `undefined` if it has been cancelled since. */
  requestedOutput(owner: Owner, request: number): { id: string; output: string } | undefined;
  /** Answers the clients that have been waiting. */
  finishAnswer(id: string, output: string): Promise<void>;
  /** Keeps a new on-demand value. Returns `false` if nobody needs it, or if it is older than the one held. */
  hold(id: string, output: string, value: unknown): boolean;
  /** The latest on-demand value with its timestamp, or `undefined` if there is none. */
  held(id: string, output: string): PlainRecord | undefined;
  /**
   * The owner has answered with its whole value and timestamp, or with `undefined` if it has none. The next
   * value then replaces the one held, and is not merged into it. Returns the patch for those who subscribe,
   * which also removes what they still have from before the owner was away. `undefined` if there is none.
   */
  replaceHeld(id: string, output: string, whole: unknown): unknown;
  isAsked(id: string, output: string): boolean;
  /** The connection of the owner has ended. Returns the IDs of the objects it owned. */
  ownerGone(owner: Owner): Promise<string[]>;
}

type DescribedOutputs = Record<string, OutputDefinition>;

export interface OwnerMessages<Owner> {
  /** A request number that nothing else sent to an owner has. */
  nextRequest(): number;
  subscribe(owner: Owner, request: number, address: string): void;
  unsubscribe(owner: Owner, address: string): void;
}

interface Asked<Owner> {
  owner: Owner;
  request: number;
  isAnswered: boolean;
  /** Answers to clients that have to wait for the owner. */
  waiting: (() => Promise<void>)[];
  /** The latest value and timestamp of an on-demand state. */
  held?: PlainRecord;
}

export function createOwnerRequests<Owner>(messages: OwnerMessages<Owner>): OwnerRequests<Owner> {
  const owners = new Map<string, Owner>();
  /** By the ID of the object, and then by the name of the output. */
  const objects = new Map<string, Map<string, Asked<Owner>>>();
  const requests = new Map<number, { id: string; output: string }>();
  /**
   * The on-demand values that subscribers can have, by ID and output. They keep them while the owner is
   * away, so these are remembered for as long as somebody subscribes, unlike what is held.
   */
  const delivered = new Map<string, Map<string, unknown>>();

  function ask(id: string, output: string, owner: Owner) {
    const request = messages.nextRequest();
    requests.set(request, { id, output });
    objects.getOrInsertComputed(id, () => new Map()).set(output, { owner, request, isAnswered: false, waiting: [] });
    messages.subscribe(owner, request, addressOfOutput(id, output));
  }

  async function forget(id: string, output: string, asked: Asked<Owner>) {
    requests.delete(asked.request);
    const outputs = objects.get(id);
    outputs?.delete(output);
    if (outputs?.size === 0) objects.delete(id);
    await answerWaiting(asked);
  }

  async function answerWaiting({ waiting }: Asked<Owner>) {
    for (const answer of waiting.splice(0)) await answer();
  }

  function forgetDelivered(id: string, output: string) {
    const outputs = delivered.get(id);
    outputs?.delete(output);
    if (outputs?.size === 0) delivered.delete(id);
  }

  return {
    announced(id, owner) {
      owners.set(id, owner);
    },

    ownerOf: (id) => owners.get(id),

    removed(id) {
      owners.delete(id);
      delivered.delete(id);
    },

    async review(id, wanted, object, described) {
      const owner = owners.get(id);
      const isNeeded = (output: string) => wanted.has(output) && object !== undefined && comesFromOwner(object, output, described);
      for (const [output, asked] of [...(objects.get(id) ?? [])]) {
        if (asked.owner === owner && isNeeded(output)) continue;
        messages.unsubscribe(asked.owner, addressOfOutput(id, output));
        await forget(id, output, asked);
      }
      for (const output of delivered.get(id)?.keys() ?? []) {
        if (!wanted.has(output)) forgetDelivered(id, output);
      }
      if (owner === undefined) return;
      for (const output of wanted) {
        if (isNeeded(output) && !objects.get(id)?.has(output)) ask(id, output, owner);
      }
    },

    async whenAnswered(id, output, answer) {
      const asked = output === undefined ? undefined : objects.get(id)?.get(output);
      if (asked && !asked.isAnswered) asked.waiting.push(answer);
      else await answer();
    },

    requestedOutput(owner, request) {
      const requested = requests.get(request);
      if (!requested) return undefined;
      return objects.get(requested.id)?.get(requested.output)?.owner === owner ? requested : undefined;
    },

    async finishAnswer(id, output) {
      const asked = objects.get(id)?.get(output);
      if (!asked) return;
      asked.isAnswered = true;
      requests.delete(asked.request);
      await answerWaiting(asked);
    },

    hold(id, output, value) {
      const asked = objects.get(id)?.get(output);
      if (!asked || !isRecord(value) || isOlder(value, asked.held)) return false;
      asked.held = applyPatch(asked.held, value) as PlainRecord;
      const outputs = delivered.getOrInsertComputed(id, () => new Map());
      outputs.set(output, applyPatch(outputs.get(output), value));
      return true;
    },

    held: (id, output) => objects.get(id)?.get(output)?.held,

    replaceHeld(id, output, whole) {
      const asked = objects.get(id)?.get(output);
      const before = delivered.get(id)?.get(output);
      if (whole !== undefined) {
        if (asked) asked.held = undefined;
        return replacingPatch(before, whole);
      }
      if (before === undefined) return undefined;
      // The owner can have sent something since it was asked, and that still counts.
      if (asked?.held) delivered.get(id)!.set(output, asked.held);
      else forgetDelivered(id, output);
      return replacingPatch(before, asked?.held ?? {});
    },

    isAsked: (id, output) => objects.get(id)?.has(output) ?? false,

    async ownerGone(gone) {
      const owned = [...owners].filter(([, owner]) => owner === gone).map(([id]) => id);
      for (const id of owned) owners.delete(id);
      for (const [id, outputs] of [...objects]) {
        for (const [output, asked] of [...outputs]) {
          if (asked.owner === gone) await forget(id, output, asked);
        }
      }
      return owned;
    },
  };
}

/**
 * Whether the output has to be asked for. An event is not in the Core DB, and an output that is missing
 * there can be one unless a definition says something else.
 */
function comesFromOwner({ outputs }: LiveObject, output: string, described: DescribedOutputs): boolean {
  if (Object.hasOwn(outputs, output)) return outputs[output]?.onDemand === true;
  return !Object.hasOwn(described, output) || described[output]?.portType === "event";
}
