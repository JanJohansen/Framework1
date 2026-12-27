import { defineComponent, h } from "vue";
import { CardTemplate } from "@f1/dashboard-sdk";
import { useOpenView } from "@f1/sdk/vue";
import { useProvidedCardNode } from "./card-node.ts";
import { cardSlotsOf, type AnySlots } from "./card-slots.ts";

/** What `NodeTemplate` shows on a card: the card of the dashboard, with the slots that the look has filled. The name of a block leads to it in its flow. */
export default defineComponent({
  name: "CardSlots",
  inheritAttrs: false,
  // The user decides how wide a card is, and it has no marks, so the others make no difference.
  props: { minHeight: { type: Number, default: 0 } },
  setup(properties, { slots }) {
    const provided = useProvidedCardNode();
    const openView = useOpenView();
    return () => {
      const { node, flowPath } = provided.value;
      const given = { minHeight: properties.minHeight, toEdges: true, ...(flowPath !== undefined && { onOpen: () => openView("flow", flowPath) }) };
      return h(CardTemplate, given, cardSlotsOf(slots as AnySlots, node, flowPath !== undefined) as never);
    };
  },
});
