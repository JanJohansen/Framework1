import { isRecord, type PlainRecord } from "@f1/protocol";
import type { ChangedOutputs } from "./define.ts";

/**
 * The object that F1 has for a plugin that it has started, such as `plugin/hue`. F1 owns it, and the
 * plugin sets its outputs, most of all `error`, which tells the user what is wrong with the plugin as a
 * whole. F1 empties `error` each time the plugin has been started.
 */
export interface PluginObject {
  readonly id: string;
  patch(changes: { outputs: ChangedOutputs<readonly string[], {}> }): void;
}

/** Also remembers what the plugin has said, for when the connection is back after it was lost. */
export interface OwnPlugin extends PluginObject {
  sendAgain(): void;
}

/** `send` is given each patch of the object. */
export function createOwnPlugin(name: string, send: (id: string, data: object) => void): OwnPlugin {
  const id = `plugin/${name}`;
  let latest: PlainRecord = {};

  return {
    id,
    patch(changes) {
      send(id, changes);
      const { outputs } = structuredClone(changes) as { outputs: PlainRecord };
      for (const [output, change] of Object.entries(outputs)) latest[output] = withOwnTimestamp(latest[output], change);
    },
    sendAgain() {
      if (Object.keys(latest).length > 0) send(id, { outputs: latest });
    },
  };
}

/** With the time when it was set, F1 can see that a value it already has is not a new one. */
function withOwnTimestamp(previous: unknown, change: unknown): unknown {
  if (!isRecord(change)) return change;
  const timed = change.value !== undefined && change.ts === undefined ? { ...change, ts: Date.now() } : change;
  return isRecord(previous) ? { ...previous, ...timed } : timed;
}
