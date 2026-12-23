// PROTOTYPE. All plugins were compiled by F1 when they were installed.
import { createApp, h, nextTick, reactive, version } from "vue";
import FlowEditor from "./FlowEditor.vue";
import FlowNode from "./FlowNode.vue";
const results: [string, boolean, string][] = [];
const check = (what: string, ok: boolean, detail = "") => results.push([what, ok, detail]);
const find = (selector: string) => document.querySelector(selector) as any;
const text = (selector: string) => find(selector)?.textContent.trim() ?? "(nothing)";
try {
  const load = (name: string) => import(/* @vite-ignore */ `/plugins/${name}.js`), report = await (await fetch("/report.json")).json();
  const lampPlugin = await load("plugin-lamp-old"), formerlyOwn = await load("plugin-own-vue");
  const lamp = reactive({ name: "Desk", on: false, brightness: 40 }), meter = reactive({ name: "Kitchen", power: 80 });
  createApp({ render: () => h(FlowEditor, { look: FlowNode, selected: false }, () => h("div", { id: "flow" }, [
    h(lampPlugin.LampNode, { object: lamp }), h(formerlyOwn.MeterNode, { object: meter }), h(lampPlugin.BareNode, { object: lamp }), h(lampPlugin.BodyOnlyNode, { object: lamp })])) }).mount("#app");
  await nextTick(); const nth = (n: number) => `#flow .node:nth-child(${n})`;
  check(`Written for Vue ${report["plugin-lamp-old"].writtenFor}, compiled by F1 with Vue ${version}: works`, text(`${nth(1)} header`).startsWith("Lamp: Desk"));
  meter.power = 33; await nextTick();
  check("The plugin that failed because it brought its own Vue now works", text(`${nth(2)} main`).includes("33 W") && formerlyOwn.vueCopy === h, text(nth(2)));
  check("A plugin that needs a newer Vue is refused at installation, with the reason", report["plugin-too-new"].missing.includes("defineVaporComponent"), JSON.stringify(report["plugin-too-new"]));
  check("Only the body is replaced: heading, inputs and outputs stay", !!find(`${nth(4)} header`) && document.querySelectorAll(`${nth(4)} .port`).length === 2);
  check("The button comes below the inputs and outputs", find(`${nth(4)} .ports`)?.compareDocumentPosition(find(`${nth(4)} .below`)) === 4);
  check("An empty template removes the heading", !text(`${nth(3)} header`).includes("Untitled") && !find(`${nth(3)} header`), find(`${nth(3)} header`)?.outerHTML ?? "removed");
  check("An empty template removes the footer", !find(`${nth(3)} footer`), find(`${nth(3)} footer`)?.outerHTML ?? "removed");
  check("Installation time", true, Object.entries(report).map(([n, r]: any) => `${n} ${r.milliseconds} ms`).join(", "));
} catch (problem) { check("No errors", false, String(problem)); }
find("#results").innerHTML = results.map(([what, ok, detail]) => `<div class="${ok ? "ok" : "bad"}">${ok ? "OK" : "FAILED"} ${what} <small>${detail.replace(/</g, "&lt;")}</small></div>`).join("");
await fetch("/results", { method: "POST", body: JSON.stringify({ page: version, results }, null, 1) });
