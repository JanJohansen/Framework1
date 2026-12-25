/** The UI of the flow plugin: a tree of the flows, and the editor in which they are drawn. */
import { definePluginUi } from "@f1/sdk/vue";
import FlowNavigation from "./FlowNavigation.vue";
import FlowView from "./FlowView.vue";

export default definePluginUi({ navigation: FlowNavigation, view: FlowView });
