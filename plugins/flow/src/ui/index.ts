/** The UI of the flow plugin: a tree of the flows, the editor in which they are drawn, and the looks of its own blocks, which are made as any plugin makes them. It also lets a dashboard show the look of any node. */
import { NodeOnCard as NodeOnCardTemplate, NodeTemplate } from "@f1/flow-sdk";
import { definePluginUi, fillTemplate, offerTemplate } from "@f1/sdk/vue";
import FlowNavigation from "./FlowNavigation.vue";
import FlowView from "./FlowView.vue";
import ButtonNode from "./looks/ButtonNode.vue";
import GraphNode from "./looks/GraphNode.vue";
import LogNode from "./looks/LogNode.vue";
import SliderNode from "./looks/SliderNode.vue";
import VideoNode from "./looks/VideoNode.vue";
import NodeOnCard from "./on-card/NodeOnCard.vue";

export default definePluginUi({
  navigation: FlowNavigation,
  view: FlowView,
  fills: [
    fillTemplate(NodeTemplate, { type: "flow.button@2", title: "Button", size: { width: 140, height: 80 }, component: ButtonNode }),
    fillTemplate(NodeTemplate, { type: "flow.slider@1", title: "Slider", size: { width: 280, height: 90 }, component: SliderNode }),
    fillTemplate(NodeTemplate, { type: "flow.graph@1", title: "Graph", size: { width: 460, height: 280 }, component: GraphNode }),
    fillTemplate(NodeTemplate, { type: "flow.video@1", title: "Video", size: { width: 360, height: 260 }, component: VideoNode }),
    fillTemplate(NodeTemplate, { type: "flow.log@1", title: "Log", size: { width: 480, height: 280 }, component: LogNode }),
  ],
  offers: [offerTemplate(NodeOnCardTemplate, NodeOnCard)],
});
