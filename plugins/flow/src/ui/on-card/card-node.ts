import { inject, provide, type ComputedRef, type InjectionKey } from "vue";
import type { NodeInfo } from "@f1/flow-sdk";

/** What `CardSlots` needs to know about the node. The look of a plugin is between the two, and knows nothing of this. */
export interface CardNode {
  readonly node: NodeInfo;
  /** The place of a block in the flow editor. Missing for an object that exists without a flow. */
  readonly flowPath?: string;
}

const key: InjectionKey<ComputedRef<CardNode>> = Symbol("node on a card");
export const provideCardNode = (node: ComputedRef<CardNode>) => provide(key, node);
export const useProvidedCardNode = () => inject(key)!;
