// PROTOTYPE. Uses V8, the same engine as Chrome. The part to run is an argument: rules, quiet, busy or forced.
import { createRenderer, defineComponent, h, nextTick, KeepAlive, ref } from "@vue/runtime-core";
import * as sdkA from "./sdk.ts";
import { writeFileSync, readFileSync, rmSync } from "node:fs";

const copy = new URL(`./sdk-copy-${process.pid}.ts`, import.meta.url);
writeFileSync(copy, readFileSync(new URL("./sdk.ts", import.meta.url)));
const sdkB: typeof sdkA = await import(copy.href);
rmSync(copy);
const part = process.argv[2] ?? "rules";

type Node = { text: string; children: Node[]; parent: Node | null };
const node = (text = ""): Node => ({ text, children: [], parent: null });
const remove = (child: Node) => { if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1); child.parent = null; };
const { createApp } = createRenderer<Node, Node>({
  insert: (child, parent, anchor) => { remove(child); const at = anchor ? parent.children.indexOf(anchor) : parent.children.length; parent.children.splice(at, 0, child); child.parent = parent; },
  remove, createElement: () => node(), createText: node, createComment: () => node(),
  setText: (target, text) => (target.text = text), setElementText: (target, text) => { target.children = []; target.text = text; },
  parentNode: (child) => child.parent, nextSibling: (child) => child.parent?.children[child.parent.children.indexOf(child) + 1] ?? null, patchProp: () => {},
});
const textOf = (from: Node): string => from.text + from.children.map(textOf).join("|");

const connection = sdkA.pageConnection();
const mount = (component: any) => { const root = node(); const app = createApp(component); app.config.warnHandler = () => {}; app.config.errorHandler = () => {}; app.mount(root); return { root, app }; };
const settle = async () => { await nextTick(); await new Promise((resolve) => setTimeout(resolve)); };
const report = (title: string, result: unknown) => { console.log(`\n${title}\n  ${JSON.stringify(result)}`); connection.sent = []; };
const panel = (sdk: typeof sdkA, address: string) => defineComponent({ setup() { const data = sdk.useF1().subscribe(address); return () => h("p", `${data.value}`); } });

if (part === "rules") {
console.log(`Vue 3.5.13, V8 ${process.versions.v8}`);

{
  const panels = ref(2);
  const { root } = mount({ setup: () => () => [panels.value > 0 && h(panel(sdkA, "log")), panels.value > 1 && h(panel(sdkA, "log"))] });
  await settle(); connection.receive("log", "Started"); await settle();
  const shown = textOf(root); const afterTwo = [...connection.sent];
  panels.value = 0; await settle();
  report("1. Two panels, then both closed", { shown, afterTwo, afterClosing: connection.sent });
}
{
  const PanelA = panel(sdkA, "log"), PanelB = panel(sdkB, "log");
  const { app, root } = mount({ setup: () => () => [h(PanelA), h(PanelB)] });
  await settle(); connection.receive("log", "Started"); await settle();
  report("2. Two copies of the SDK on one page", { separateModules: sdkA.useF1 !== sdkB.useF1, shown: textOf(root), sent: connection.sent });
  app.unmount(); await settle(); connection.sent = [];
}
{
  const page = ref("a"); const PageA = panel(sdkA, "lamp"), PageB = panel(sdkA, "lamp");
  const { app } = mount({ setup: () => () => (page.value === "a" ? h(PageA) : h(PageB)) });
  await settle(); connection.sent = [];
  page.value = "b"; await settle();
  report("3. One page replaced by another that shows the same", { sent: connection.sent });
  app.unmount(); await settle(); connection.sent = [];
}
{
  const open = ref(true);
  const Late = defineComponent({ setup() { const f1 = sdkA.useF1(); setTimeout(() => f1.subscribe("late"), 5); return () => h("p"); } });
  const { app } = mount({ setup: () => () => open.value && h(Late) });
  await new Promise((resolve) => setTimeout(resolve, 20)); const whileOpen = [...connection.sent];
  open.value = false; await settle();
  const after = [...connection.sent]; connection.sent = [];
  open.value = true; await nextTick(); open.value = false;
  await new Promise((resolve) => setTimeout(resolve, 20));
  report("4. Subscribing later than setup", { whileOpen, after, closedBeforeItSubscribed: connection.sent });
  app.unmount();
}
{
  const Broken = defineComponent({ setup() { sdkA.useF1().subscribe("broken"); throw new Error("setup failed"); } });
  const { app } = mount({ setup: () => () => h(Broken) });
  await settle(); const afterError = [...connection.sent];
  app.unmount(); await settle();
  report("5. A component that fails in setup", { afterError, afterUnmount: connection.sent });
}
{
  const page = ref("a"); const Kept = panel(sdkA, "kept"), Other = defineComponent({ setup: () => () => h("p") });
  const { app } = mount({ setup: () => () => h(KeepAlive as any, null, { default: () => h(page.value === "a" ? Kept : Other) }) });
  await settle(); page.value = "b"; await settle();
  report("6. A page hidden with KeepAlive", { sent: connection.sent });
  app.unmount(); await settle(); connection.sent = [];
}
}

// The alternative: nothing is done when the component is removed. Only a weak reference notices.
const collected = new Map<string, number>(); const registry = new FinalizationRegistry<string>((name) => collected.set(name, performance.now()));
const waitFor = async (name: string, milliseconds: number, work = () => {}) => {
  const start = performance.now();
  while (!collected.has(name) && performance.now() - start < milliseconds) { work(); await new Promise((resolve) => setTimeout(resolve, 10)); }
  return collected.has(name) ? `${Math.round(collected.get(name)! - start)} ms` : `not within ${milliseconds / 1000} s`;
};
const openAndClose = async (name: string) => {
  const open = ref(true);
  const Weak = defineComponent({ setup() { const user = { name }; registry.register(user, name); const data = sdkA.useF1().subscribe(name); return () => h("p", `${user.name}${data.value}`); } });
  mount({ setup: () => () => open.value && h(Weak) }); await settle(); open.value = false; await settle();
};
if (part === "quiet") { await openAndClose("quiet"); console.log(`Weak reference, quiet page: ${await waitFor("quiet", 50_000)}`); }
if (part === "busy") {
  await openAndClose("busy"); let garbage: unknown;
  console.log(`Weak reference, page that creates 10,000 objects every 10 ms: ${await waitFor("busy", 50_000, () => (garbage = Array.from({ length: 10_000 }, (_, i) => ({ i, text: `${i}` }))))}`);
}
if (part === "forced") {
  await openAndClose("forced"); console.log(`Weak reference, when cleaning of memory is forced: ${await waitFor("forced", 5_000, () => globalThis.gc?.())}`);
  let received = 0;
  const source = new Set<WeakRef<{ listen: () => void }>>();
  const listenOnly = () => { source.add(new WeakRef({ listen: () => received++ })); };
  listenOnly(); const send = () => { for (const each of source) each.deref()?.listen(); };
  send(); const before = received; await settle(); globalThis.gc?.(); await settle(); send();
  console.log(`A listener that nobody else holds on to: received ${before} before cleaning, and ${received - before} after`);
}
