/** The UI of the dashboard plugin: pages of cards that a user puts together, with devices, values and what other plugins show for their types. */
import { definePluginUi } from "@f1/sdk/vue";
import DashboardNavigation from "./DashboardNavigation.vue";
import DashboardView from "./DashboardView.vue";

export default definePluginUi({ navigation: DashboardNavigation, view: DashboardView });
