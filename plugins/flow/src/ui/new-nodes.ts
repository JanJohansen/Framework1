import { shallowReactive } from "vue";
import type { NewNodeObject } from "@f1/flow-sdk";

/** What an entry of another plugin in the list of blocks says about itself. */
export interface NewNodeEntry {
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly category: string;
  readonly picture?: string | undefined;
  make(): Promise<NewNodeObject>;
}

/** The entries that are in the list now, by their keys. Each `NewNode.vue` adds its own, and the editor finds here what to call when one is dropped. There is one list on the page. */
export const newNodes = shallowReactive(new Map<string, NewNodeEntry>());
