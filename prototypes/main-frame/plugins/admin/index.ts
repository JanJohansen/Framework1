import { definePlugin } from "../../sdk/index.ts";
import Navigation from "./Navigation.vue";
import View from "./View.vue";
export default definePlugin({ navigation: Navigation, view: View, atBottom: true });
