import { createApp, h, nextTick, reactive, version } from "vue";
import App from "./App.vue";
import FlowEditor from "./FlowEditor.vue";
import FlowNode from "./FlowNode.vue";
const load = (name: string) => import(/* @vite-ignore */ `/plugins/${name}.js`);
const warnings: string[] = [];
const warn = console.warn; console.warn = (...parts) => { warnings.push(String(parts[0])); warn(...parts); };
const results: [string, boolean, string][] = [];
const check = (what: string, ok: boolean, detail = "") => results.push([what, ok, detail]);
const find = (selector: string) => document.querySelector(selector) as any;
const text = (selector: string) => find(selector)?.textContent.trim() ?? "(nothing)";

const oldPlugin = await load("plugin-lamp-old"), newPlugin = await load("plugin-meter-new"), ownVue = await load("plugin-own-vue");
const lamp = reactive({ name: "Desk", on: false, brightness: 40 });
const meter = reactive({ name: "Kitchen", power: 12.4 });
const view = reactive({ selected: false });
createApp(App, { lamp, meter, view, oldPlugin, newPlugin }).mount("#app");
await nextTick();

const node = "#flow .node:nth-child(1)", meterNode = "#flow .node:nth-child(2)";
check(`Plugin built with Vue ${oldPlugin.builtWith} fills title and body`, text(`${node} header`).startsWith("Lamp: Desk") && text(`${node} main`) === "Off", text(node));
check(`Plugin built with Vue ${newPlugin.builtWith} fills title and body`, text(`${meterNode} main`).includes("12 W"), text(meterNode));
check("A slot that is not filled shows the default of the flow editor", text(`${node} footer`) === "Default footer");
view.selected = true; await nextTick();
check("Data from the flow editor reaches the slot, and updates", text(`${node} header`).includes("(selected)"));
lamp.on = true; meter.power = 80; await nextTick();
check("A live value updates inside the slots of both plugins", text(`${node} main`) === "On" && text(`${meterNode} main`).includes("80 W"));
find(`${node} button`).click(); find(`${node} button`).click(); await nextTick();
check("A click in one slot updates another slot of the same component", text(`${node} header`).includes("2 clicks"), text(`${node} header`));
check("A slot can appear while running (v-if on a slot)", text(`${node} footer`) === "Clicked more than once", text(`${node} footer`));
check("Another flow editor works with the same plugin", text("#other .other-node i") === "On", text("#other"));
const big = "#flow .node:nth-child(3)";
check("A node can replace everything with one big button", !!find(`${big} .big`) && !find(`${big} header`) && !find(`${big} main`) && !find(`${big} footer`), text(big));
check("Other nodes keep the default heading, inputs and outputs", !!find(`${node} header`) && document.querySelectorAll(`${node} .port`).length === 2);
check("The big button can still place a port where it wants", document.querySelectorAll(`${big} .port`).length === 1);
const wasOn = lamp.on; find(`${big} .big`).click(); await nextTick();
check("The big button changes the object, and the other node follows", lamp.on !== wasOn && text(`${node} main`) === (lamp.on ? "On" : "Off"));
find(`${big} .big`).click(); await nextTick();
const slider = find("#editor .slider");
check("Property editor: one field is replaced, the others are generic", !!slider && document.querySelectorAll("#editor .generic").length === 2);
slider.value = "75"; slider.dispatchEvent(new Event("input")); await nextTick();
check("The replaced field can change the object", lamp.brightness === 75, String(lamp.brightness));
check("Object UI decides where the parts of the property editor go", find("#layout td:nth-child(1) input")?.value === "75" && find("#layout td:nth-child(2) input")?.value === "Desk");
check("Without a flow editor there is a message, not a crash", text("#missing").includes("flow.node@1"), text("#missing"));
check("Vue gave no warnings", warnings.length === 0, warnings.join(" | ").slice(0, 300));
check("Both plugins use the Vue copy of the page", oldPlugin.vueCopy === h && newPlugin.vueCopy === h);
check("The page can detect a plugin that brings its own Vue", ownVue.vueCopy !== h);

const before = warnings.length; let error = "";
const app = createApp({ render: () => h(FlowEditor, { look: FlowNode, selected: false }, () => h(ownVue.MeterNode, { object: meter })) });
app.config.errorHandler = (problem) => { error = String(problem); };
try { app.mount("#own"); await nextTick(); } catch (problem) { error = String(problem); }
meter.power = 33; await nextTick();
const broken = !!error || !text("#own").includes("33 W");
check("As expected, a plugin with its own Vue does NOT work in the slot", broken, error || `shows "${text("#own")}" instead of 33 W, ${warnings.length - before} warnings`);

find("#results").innerHTML = `<p>Page: Vue ${version}</p>` + results.map(([what, ok, detail]) => `<div class="${ok ? "ok" : "bad"}">${ok ? "OK" : "FAILED"} ${what} <small></small></div>`).join("");
await fetch("/results", { method: "POST", body: JSON.stringify({ page: version, results }, null, 1) });
