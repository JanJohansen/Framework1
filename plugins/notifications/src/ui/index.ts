/** The UI of the notification center: the current notifications, the notification log and the sources. F1 itself keeps the notifications, so there is no plugin server. */
import { definePluginUi } from "@f1/sdk/vue";
import NotificationsNavigation from "./NotificationsNavigation.vue";
import NotificationsView from "./NotificationsView.vue";

export default definePluginUi({ navigation: NotificationsNavigation, view: NotificationsView });
