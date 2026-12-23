// PROTOTYPE. Loads the plugins, and shows the version of the frame that the address asks for.
import { createApp, h, shallowReactive } from "vue";
import type { Plugin } from "../sdk/index.ts";
import "./shared.css";
import App from "./App.vue";

const unguarded = new URLSearchParams(location.search).has("unguarded");
const plugins = shallowReactive<Record<string, Plugin>>({});
for (const name of await (await fetch("/plugins.json")).json()) {
  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = `/plugins/${name}${unguarded ? ".unguarded" : ""}.css`;
  document.head.append(style);
  plugins[name] = (await import(/* @vite-ignore */ `/plugins/${name}.js`)).default;
}
createApp({ render: () => h(App, { plugins }) }).mount("#app");
