// PROTOTYPE. See the README in this plugin.
import { definePluginUi } from "@f1/sdk/vue";
import ExplorerNavigation from "./ExplorerNavigation.vue";
import ExplorerView from "./ExplorerView.vue";

export default definePluginUi({ navigation: ExplorerNavigation, view: ExplorerView });
