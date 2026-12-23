// PROTOTYPE. The page is already built and running. One plugin comes from its own Vite server, another is installed later.
import { createApp, defineComponent, h, nextTick, reactive, shallowRef } from "vue";
import FlowEditor from "./FlowEditor.vue";
import FlowNode from "./FlowNode.vue";
const results: [string, boolean, string][] = [];
const check = (what: string, ok: boolean, detail = "") => results.push([what, ok, detail]);
const text = (selector: string) => (document.querySelector(selector) as any)?.textContent.trim() ?? "(nothing)";
const until = async (test: () => boolean) => { for (let i = 0; i < 40 && !test(); i++) await new Promise((r) => setTimeout(r, 100)); return test(); };
const started = performance.timeOrigin, errors: string[] = [];
addEventListener("error", (e) => errors.push(e.message));
const vite: string[] = [];
for (const level of ["debug", "log", "warn", "error"] as const) { const write = console[level]; console[level] = (...parts: any[]) => { vite.push(parts.map(String).join(" ").slice(0, 160)); write(...parts); }; }
try {
  const lamp = reactive({ name: "Desk", on: true, brightness: 40 }), meter = reactive({ name: "Kitchen", power: 50 });
  const plugin = await import(/* @vite-ignore */ "http://localhost:5181/index.ts");
  const late = shallowRef<any>(null);
  createApp(defineComponent({ setup: () => () => h(FlowEditor, { look: FlowNode, selected: false }, () => [h(plugin.LampNode, { object: lamp }), late.value && h(late.value, { object: meter })]) })).mount("#app");
  await nextTick();
  check("A plugin from its own Vite server fills the slots of the running page", text(".node header").startsWith("Lamp: Desk"), text(".node header"));
  check("It uses the Vue copy of the page", plugin.vueCopy === h);
  (document.querySelector(".lamp-button") as any).click(); await nextTick();
  check("The page connects to the Vite server of the plugin", await until(() => vite.some((line) => line.includes("connected."))));
  const editedAt = performance.now();
  await fetch("/edit", { method: "POST" });
  const updated = await until(() => text(".node header").startsWith("LAMP EDITED"));
  check("An edit to the plugin's source appears in the running page", updated, `${text(".node header")} after ${Math.round(performance.now() - editedAt)} ms; Vite said: ${vite.join(" / ")}`);
  check("The click count is kept, so the page and the component state survive", text(".node header").includes("1 clicks"), text(".node header"));
  const missing = await fetch("/plugins/plugin-late.js"); check("The second plugin is not installed yet", missing.status === 404);
  await fetch("/install", { method: "POST" });
  late.value = (await import(/* @vite-ignore */ "/plugins/plugin-late.js")).MeterNode; await nextTick();
  check("A plugin installed while the page is open works without a reload", text(".node:nth-of-type(2) main").includes("50 W"), text(".node:nth-of-type(2)"));
} catch (problem) { errors.push(String(problem)); }
check("No errors", errors.length === 0, errors.join(" | "));
await fetch("/results", { method: "POST", body: JSON.stringify({ results }, null, 1) });
