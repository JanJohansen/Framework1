import type { Client, LiveObject, Subscription } from "@f1/sdk";
import { audioBrowser } from "../types/index.ts";
import type { Target } from "./passing.ts";

/** The browsers that play audio, and which of them are connected. Get it from `followBrowsers`. */
export interface Browsers {
  connected(): readonly Target[];
  /** What is known of a browser, also when it is offline. `usualName` is what it was called last. */
  find(id: string, usualName: string): Target;
  onChange(listener: () => void): void;
}

export async function followBrowsers(f1: Client): Promise<Browsers> {
  const found = f1.subscribe({ type: audioBrowser.name, online: true }, ["name"]) as unknown as Subscription<Record<string, LiveObject> | undefined>;
  const listeners: (() => void)[] = [];
  found.onChange(() => listeners.forEach((listener) => listener()));
  await found.ready;
  const targetOf = (id: string, { name = id }: { readonly name?: string | undefined }): Target => ({ id, name, isOnline: true });
  return {
    connected: () => Object.entries(found.data ?? {}).map(([id, object]) => targetOf(id, object)),
    find(id, name) {
      const object = found.data?.[id];
      return object ? targetOf(id, object) : { id, name, isOnline: false };
    },
    onChange: (listener) => void listeners.push(listener),
  };
}
