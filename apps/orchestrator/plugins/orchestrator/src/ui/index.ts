/** The UI of the orchestrator: the overview, the teams, the debugger and the configuration. */
import { definePluginUi } from "@f1/sdk/vue";
import AgentsNavigation from "./AgentsNavigation.vue";
import AgentsView from "./AgentsView.vue";

export default definePluginUi({ navigation: AgentsNavigation, view: AgentsView });
