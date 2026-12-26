/** The UI of the flow plugin: a tree of the flows, the editor in which they are drawn, and the looks of its own blocks, which are made as any plugin makes them. */
import { CardTemplate } from "@f1/dashboard-sdk";
import { NodeTemplate } from "@f1/flow-sdk";
import { definePluginUi, fillTemplate } from "@f1/sdk/vue";
import FlowNavigation from "./FlowNavigation.vue";
import FlowView from "./FlowView.vue";
import ButtonNode from "./looks/ButtonNode.vue";
import GraphCard from "./looks/GraphCard.vue";
import GraphNode from "./looks/GraphNode.vue";
import SliderNode from "./looks/SliderNode.vue";

export default definePluginUi({
  navigation: FlowNavigation,
  view: FlowView,
  fills: [
    fillTemplate(NodeTemplate, { type: "flow.button@1", title: "Button", component: ButtonNode }),
    fillTemplate(NodeTemplate, { type: "flow.slider@1", title: "Slider", component: SliderNode }),
    fillTemplate(NodeTemplate, { type: "flow.graph@1", title: "Graph", component: GraphNode }),
    fillTemplate(CardTemplate, { type: "flow.graph@1", title: "Graph in a flow", component: GraphCard }),
  ],
});
