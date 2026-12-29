// The types of Vite, for the style sheet.
/// <reference types="../../../../framework/main-frame/node_modules/vite/client" />
import { createApp } from "vue";
import "../../../../framework/main-frame/src/style.css";
import App from "./App.vue";

createApp(App).mount("#app");
