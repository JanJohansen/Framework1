// PROTOTYPE. The lamp plugin runs in its own Vue 3.4, inside a page with 3.5. Its source code is not changed.
import { createApp, h, nextTick, reactive, version } from "vue";
import FlowEditor from "./FlowEditor.vue"; import FlowNode from "./FlowNode.vue"; import PropertyEditorPlugin from "./PropertyEditorPlugin.vue"; import { SeparatePlugin } from "./SeparatePlugin";
const results: [string, boolean, string][] = [], errors: string[] = [];
addEventListener("error", (e) => errors.push(e.message)); addEventListener("unhandledrejection", (e) => errors.push(String(e.reason)));
const check = (what: string, ok: boolean, detail = "") => results.push([what, ok, detail]);
const find = (selector: string) => document.querySelector(selector) as any, text = (selector: string) => find(selector)?.textContent.trim() ?? "(nothing)";
const settle = async () => { for (let i = 0; i < 12; i++) await nextTick(); };
try {
  const load = (name: string) => import(/* @vite-ignore */ `/plugins/${name}.js`), report = await (await fetch("/report.json")).json();
  const lampPlugin = await load("plugin-lamp-old.separate"), shared = await load("plugin-lamp-old");
  const newName = report["plugin-too-new"].missing.length ? "plugin-too-new.separate" : "plugin-too-new", tooNew = await load(newName);
  const lamp = reactive({ name: "Desk", on: false, brightness: 40 }), meter = reactive({ name: "Kitchen", power: 80 }), view = reactive({ selected: false, shown: true });
  const separate = (id: string, plugin: any, component: string, object: any) => h("div", { id }, [h(SeparatePlugin, { plugin, component, object, id })]);
  createApp({ render: () => [h(FlowEditor, { look: FlowNode, selected: view.selected }, () => [
      separate("lamp", lampPlugin, "LampNode", lamp), separate("meter", tooNew, "MeterNode", meter), separate("bare", lampPlugin, "BareNode", lamp), separate("big", lampPlugin, "BigButtonNode", lamp), separate("body", lampPlugin, "BodyOnlyNode", lamp)]),
    h(PropertyEditorPlugin, null, () => [separate("editor", lampPlugin, "LampObject", lamp), view.shown && separate("layout", lampPlugin, "LampObjectOwnLayout", lamp)])] }).mount("#app");
  await settle();
  check(`The plugin really runs in its own Vue ${lampPlugin.version}, in a page with ${version}`, lampPlugin.vueCopy !== h && lampPlugin.version !== version);
  check("Title and body are in the right places of the flow editor's template", text("#lamp header").startsWith("Lamp: Desk") && text("#lamp main") === "Off", text("#lamp"));
  check("A slot that is left out shows the default", text("#lamp footer") === "Default footer");
  view.selected = true; await settle(); check("Data from the flow editor reaches the slot, and updates", text("#lamp header").includes("(selected)"), text("#lamp header"));
  lamp.on = true; meter.power = 33; await settle(); check("Live values update", text("#lamp main") === "On", text("#lamp main"));
  check(`The plugin that F1 had to refuse (${report["plugin-too-new"].missing}) works with its own Vue`, newName.endsWith("separate") && text("#meter main").includes("33 W"), text("#meter"));
  find("#lamp button").click(); find("#lamp button").click(); await settle();
  check("A click in one slot updates another slot", text("#lamp header").includes("2 clicks"), text("#lamp header"));
  check("A slot can appear while running", text("#lamp footer") === "Clicked more than once", text("#lamp footer"));
  check("Empty templates remove heading and footer", !find("#bare header") && !find("#bare footer") && text("#bare main") === "Only text", find("#bare .node")?.innerHTML ?? "");
  check("Only the body is replaced, and ports stay", !!find("#body header") && document.querySelectorAll("#body .port").length === 2 && !!find("#body main .below"));
  check("One big button replaces everything, with a port placed by the plugin", !!find("#big .big") && !find("#big header") && document.querySelectorAll("#big .port").length === 1, text("#big"));
  find("#big .big").click(); await settle(); check("The plugin can change the live object", lamp.on === false && text("#lamp main") === "Off");
  const slider = find("#editor .slider"); check("Property editor: one field is replaced, the others are generic", !!slider && document.querySelectorAll("#editor .generic").length === 2, text("#editor"));
  slider.value = "75"; slider.dispatchEvent(new Event("input")); await settle(); check("The replaced field can change the object", lamp.brightness === 75, String(lamp.brightness));
  check("Object UI decides where the parts of the property editor go", find("#layout td:nth-child(1) input")?.value === "75" && find("#layout td:nth-child(2) input")?.value === "Desk");
  view.shown = false; await settle(); check("It can be removed again", !find("#layout"));

  const measure = async (kind: string) => {
    const element = document.body.appendChild(document.createElement("div")), started = performance.now();
    const app = createApp({ render: () => h(FlowEditor, { look: FlowNode, selected: false }, () => Array.from({ length: 200 }, (_, i) => kind === "shared" ? h(shared.LampNode, { key: i, object: lamp }) : h(SeparatePlugin, { key: i, plugin: lampPlugin, component: "LampNode", object: lamp, id: `lamp-${i}` }))) });
    app.mount(element); await settle(); const mounted = performance.now() - started, complete = element.querySelectorAll("header").length === 200 && element.querySelectorAll(".lamp-button").length === 200;
    const updateStart = performance.now(); lamp.on = !lamp.on; await settle(); const updated = performance.now() - updateStart; app.unmount(); element.remove(); return { mounted, updated, complete };
  };
  const median = (values: number[]) => Math.round(values.sort((a, b) => a - b)[Math.floor(values.length / 2)]), numbers: any = {};
  for (const kind of ["shared", "separate"]) { await measure(kind); const runs = []; for (let i = 0; i < 7; i++) runs.push(await measure(kind)); numbers[kind] = `show ${median(runs.map((r) => r.mounted))} ms, update all ${median(runs.map((r) => r.updated))} ms, complete ${runs.every((r) => r.complete)}`; }
  check("200 nodes", Object.values(numbers).every((line: any) => line.endsWith("true")), JSON.stringify(numbers)); check("Size of the plugin with its own Vue", true, JSON.stringify(report));
} catch (problem: any) { errors.push(problem.stack ?? String(problem)); }
check("No errors", errors.length === 0, errors.slice(0, 3).join(" | "));
find("#results").innerHTML = results.map(([what, ok, detail]) => `<div class="${ok ? "ok" : "bad"}">${ok ? "OK" : "FAILED"} ${what} <small>${detail.replace(/</g, "&lt;")}</small></div>`).join("");
await fetch("/results", { method: "POST", body: JSON.stringify({ page: version, results }, null, 1) });
