/** The UI of the orchestrator: the overview, the agents, the teams, the debugger and the configuration, and the harnesses in the footer. */
import { definePluginUi } from "@f1/sdk/vue";
import AgentsNavigation from "./AgentsNavigation.vue";
import AgentsStatus from "./AgentsStatus.vue";
import AgentsView from "./AgentsView.vue";

export default definePluginUi({ navigation: AgentsNavigation, status: AgentsStatus, view: AgentsView });
