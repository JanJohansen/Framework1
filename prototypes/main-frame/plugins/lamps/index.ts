import { definePlugin } from "../../sdk/index.ts";
import Navigation from "./Navigation.vue";
import Status from "./Status.vue";
import Tool from "./Tool.vue";
import View from "./View.vue";
export default definePlugin({ navigation: Navigation, view: View, tool: Tool, status: Status });
