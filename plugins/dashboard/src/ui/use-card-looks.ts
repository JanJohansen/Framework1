import { CardTemplate } from "@f1/dashboard-sdk";
import { NodeOnCard, NodeTemplate } from "@f1/flow-sdk";
import type { ObjectSummary } from "@f1/sdk";
import { useFills, useIsOffered } from "@f1/sdk/vue";
import { cardLooks, type CardLook } from "./looks.ts";

/** Finds the looks that an object can have on a card, with the one to show first. Those of nodes are there when the flow plugin is. Call it in `setup`. */
export function useCardLooks(): (object: Pick<ObjectSummary, "type" | "owner">) => CardLook[] {
  const ofCards = useFills(CardTemplate);
  const ofNodes = useFills(NodeTemplate);
  const canShowNodes = useIsOffered(NodeOnCard);
  return ({ type, owner }) => cardLooks(type, owner, ofCards.value, canShowNodes.value ? ofNodes.value : []);
}
