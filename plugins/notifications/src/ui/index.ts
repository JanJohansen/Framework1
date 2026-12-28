/** The UI of the notification center: what people are told now, what they were told, and where it comes from. F1 itself keeps the notifications, so there is no plugin server. */
import { definePluginUi } from "@f1/sdk/vue";
import NotificationsNavigation from "./NotificationsNavigation.vue";
import NotificationsView from "./NotificationsView.vue";

export default definePluginUi({ navigation: NotificationsNavigation, view: NotificationsView });
