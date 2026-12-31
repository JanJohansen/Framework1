/** The UI of the Video plugin: the page where this browser is made a camera and the others are seen, and a sign at the top while somebody looks. */
import { definePluginUi } from "@f1/sdk/vue";
import VideoNavigation from "./VideoNavigation.vue";
import VideoTool from "./VideoTool.vue";
import VideoView from "./VideoView.vue";

export default definePluginUi({ navigation: VideoNavigation, view: VideoView, tool: VideoTool });
