import { expect, test } from "bun:test";
import { defineTemplate, fillTemplate, isFilled, NavigationTemplate, offerTemplate, provideFills, provideOffers, providePluginName, provideTemplate, provideTemplateInside, provideViewPath, TemplateSlot, usePluginName, useViewPath, ViewTemplate, type AvailableFill, type Offer } from "@f1/sdk/vue";
import { defineComponent, h, nextTick, ref, shallowRef, type Component } from "vue";
import { loadSeparateSdk } from "./separate-sdk.ts";
import { createTestApp, textOf, type TestNode } from "./vue-renderer.ts";

const NodeTemplate = defineTemplate<{ title?: string }, { heading: { selected: boolean }; body: {} }>("flow.node@1");
const selected = ref(false);

/** What a flow editor could put around the slots. */
const FlowNode = defineComponent({
  props: { title: { type: String, default: "Untitled" } },
  setup(properties, { slots }) {
    return () => [
      h(TemplateSlot, { as: "header", content: slots.heading, data: { selected: selected.value } }, () => `[${properties.title}]`),
      h(TemplateSlot, { content: slots.body }, () => "(no body)"),
    ];
  },
});

function mount(component: Component, provided: Component | undefined = FlowNode) {
  selected.value = false;
  const { app, root } = createTestApp(component);
  if (provided) provideTemplate(app, NodeTemplate, provided);
  app.mount(root);
  return { root, text: () => textOf(root) };
}

/** Elements and texts without anything in them. A comment, which Vue uses to mark a place, is one of them. */
const elementsWithText = (node: TestNode): number => node.children.filter((child) => textOf(child) !== "").length;

test("a slot that is left out shows the default of the template", () => {
  expect(mount(() => h(NodeTemplate)).text()).toBe("[Untitled](no body)");
});

test("a property of a template reaches what the page provides, and is updated", async () => {
  const title = ref("Lamp");
  const { text } = mount(() => h(NodeTemplate, { title: title.value }));
  expect(text()).toBe("[Lamp](no body)");
  title.value = "Meter";
  await nextTick();
  expect(text()).toBe("[Meter](no body)");
});

test("a filled slot shows its content instead, with data from the template", async () => {
  const name = ref("Reading lamp");
  const { text } = mount(() => h(NodeTemplate, null, { heading: (data: { selected: boolean }) => `${name.value}${data.selected ? " selected" : ""}` }));
  expect(text()).toBe("Reading lamp(no body)");
  selected.value = true;
  await nextTick();
  expect(text()).toBe("Reading lamp selected(no body)");
  name.value = "Ceiling";
  await nextTick();
  expect(text()).toBe("Ceiling selected(no body)");
});

test("a slot that is filled with nothing is empty, and its element is gone", async () => {
  const isShown = ref(false);
  const { root, text } = mount(() => h(NodeTemplate, null, { heading: () => (isShown.value ? "Heading" : null), body: () => [" "] }));
  expect(text().trim()).toBe("");
  const before = elementsWithText(root);
  isShown.value = true;
  await nextTick();
  expect(text().trim()).toBe("Heading");
  expect(elementsWithText(root)).toBe(before + 1);
  isShown.value = false;
  await nextTick();
  expect(text().trim()).toBe("");
});

test("a template can ask whether a slot has any content", async () => {
  const isShown = ref(false);
  const Panel = defineComponent((_, { slots }) => () => `${isFilled(slots.heading, { selected: true })} ${isFilled(slots.body)}`);
  const { text } = mount(() => h(NodeTemplate, null, { heading: ({ selected }: { selected: boolean }) => (selected && isShown.value ? "Heading" : null) }), Panel);
  expect(text()).toBe("false false");
  isShown.value = true;
  await nextTick();
  expect(text()).toBe("true false");
});

test("a slot can be filled later, and left out again", async () => {
  const isFilled = ref(false);
  const { text } = mount(() => h(NodeTemplate, null, isFilled.value ? { body: () => "Body" } : {}));
  expect(text()).toBe("[Untitled](no body)");
  isFilled.value = true;
  await nextTick();
  expect(text()).toBe("[Untitled]Body");
  isFilled.value = false;
  await nextTick();
  expect(text()).toBe("[Untitled](no body)");
});

test("a template that nobody provides says so, and the rest is shown", () => {
  const { app, root } = createTestApp(() => [h("p", "Before. "), h(NodeTemplate, null, { body: () => "Body" }), h("p", " After.")]);
  app.mount(root);
  expect(textOf(root)).toBe('Before. Nothing here can show "flow.node@1" After.');
});

test("a plugin with a copy of the SDK fills the templates that the page provides", async () => {
  const separate = await loadSeparateSdk();
  expect(separate.ViewTemplate).not.toBe(ViewTemplate);
  const { app, root } = createTestApp(() => [
    h(separate.NavigationTemplate, { title: "Lamps" }, { badge: () => "3" }),
    h(separate.ViewTemplate, { title: "Lamps" }, { default: () => "A list of lamps" }),
  ]);
  provideTemplate(
    app,
    NavigationTemplate,
    defineComponent({ props: { title: String }, setup: ({ title }, { slots }) => () => ["Entry ", title, " ", slots.badge?.(), ". "] }),
  );
  provideTemplate(app, ViewTemplate, defineComponent({ props: { title: String }, setup: ({ title }, { slots }) => () => ["View ", title, ": ", slots.default?.()] }));
  app.mount(root);
  expect(textOf(root)).toBe("Entry Lamps 3. View Lamps: A list of lamps");
});

test("a view changes its part of the web address with a function that the page provides, also from another copy of the SDK", async () => {
  const separate = await loadSeparateSdk();
  const asked: unknown[] = [];
  const View = defineComponent(() => {
    const changePath = separate.useViewPath();
    changePath("hue/lamp-3");
    changePath();
    return () => "View";
  });
  const { app, root } = createTestApp(
    defineComponent(() => {
      provideViewPath((path) => asked.push(path));
      return () => h(View);
    }),
  );
  app.mount(root);
  expect(asked).toEqual(["hue/lamp-3", undefined]);
});

test("useViewPath says so when it is not used in a view", () => {
  const { app, root } = createTestApp(defineComponent(() => (useViewPath(), () => "")));
  let error: unknown;
  app.config.errorHandler = (reason) => (error = reason);
  app.config.warnHandler = () => {};
  app.mount(root);
  expect(String(error)).toContain("shown in a view");
});

/** The texts on the page, each with the plugin whose styles count for it. The innermost area decides. */
function ownersOf(node: TestNode, owner = "page"): string[] {
  const inside = "data-frame" in node.attributes || "data-plugin" in node.attributes ? String(node.attributes["data-plugin"] ?? "page") : owner;
  return [...(node.text === "" ? [] : [`${inside}: ${node.text}`]), ...node.children.flatMap((child) => ownersOf(child, inside))];
}

test("a plugin provides a template to others inside itself, and what each of them shows is marked as its own", async () => {
  const separate = await loadSeparateSdk();
  const isShown = ref(true);
  const NameOfPlugin = defineComponent(() => () => `belongs to ${usePluginName()}`);
  const Lamp = defineComponent(() => {
    return () => h(separate.defineTemplate("flow.node@1"), { title: "Lamp" }, { heading: ({ selected }: { selected: boolean }) => (isShown.value ? [`Heading ${selected} `, h(NameOfPlugin)] : null) });
  });
  /** As the page does around everything that comes from a plugin. */
  const placeOf = (plugin: string, content: Component) =>
    defineComponent(() => {
      providePluginName(plugin);
      return () => h(content);
    });
  const Flow = defineComponent(() => {
    provideTemplateInside(NodeTemplate, defineComponent({ props: FlowNode.props, setup: (_, { slots }) => () => [h(FlowNode, { title: "Lamp" }, slots), h(NameOfPlugin)] }));
    return () => h(placeOf("hue", Lamp));
  });
  selected.value = false;
  const { app, root } = createTestApp(placeOf("flow", Flow));
  app.mount(root);
  expect(ownersOf(root)).toEqual(["hue: Heading false ", "hue: belongs to hue", "flow: (no body)", "flow: belongs to flow"]);
  selected.value = true;
  await nextTick();
  expect(ownersOf(root)[0]).toBe("hue: Heading true ");
  isShown.value = false;
  await nextTick();
  expect(ownersOf(root)).toEqual(["flow: (no body)", "flow: belongs to flow"]);
});

test("a plugin finds what others show in its template, also when a plugin comes or goes", async () => {
  const separate = await loadSeparateSdk();
  const lamp = fillTemplate(NodeTemplate, { type: "hue.lamp@1", title: "Lamp", component: () => "" });
  const other = separate.fillTemplate(separate.defineTemplate("explorer.object@1"), { type: { name: "hue.lamp@1" }, title: "Lamp", component: () => "" });
  const fills = ref<AvailableFill[]>([{ ...lamp, plugin: "hue" }, { ...other, plugin: "hue" }]);
  const Flow = defineComponent(() => {
    const found = separate.useFills(NodeTemplate);
    return () => found.value.map(({ plugin, type, title }) => `${plugin} ${type} ${title}. `);
  });
  const { app, root } = createTestApp(
    defineComponent(() => {
      provideFills(() => fills.value);
      return () => h(Flow);
    }),
  );
  app.mount(root);
  expect(textOf(root)).toBe("hue hue.lamp@1 Lamp. ");
  fills.value = [...fills.value, { ...lamp, plugin: "demo", title: "Other" }];
  await nextTick();
  expect(textOf(root)).toBe("hue hue.lamp@1 Lamp. demo hue.lamp@1 Other. ");
});

test("a plugin places what another one offers, as long as that one is there", async () => {
  const separate = await loadSeparateSdk();
  const Properties = defineTemplate<{ id: string }>("explorer.properties@1");
  const shown = offerTemplate(Properties, defineComponent({ props: { id: String }, setup: ({ id }) => () => `Properties of ${id}` }));
  const offers = shallowRef<Offer[]>([]);
  const Flow = defineComponent(() => {
    const isOffered = separate.useIsOffered(Properties);
    const Own = separate.defineTemplate("explorer.properties@1");
    return () => (isOffered.value ? h(Own, { id: "hue/lamp" }) : "Nobody offers it");
  });
  const { app, root } = createTestApp(
    defineComponent(() => {
      provideOffers(() => offers.value);
      return () => h(Flow);
    }),
  );
  app.mount(root);
  expect(textOf(root)).toBe("Nobody offers it");
  offers.value = [shown];
  await nextTick();
  expect(textOf(root)).toBe("Properties of hue/lamp");
  offers.value = [];
  await nextTick();
  expect(textOf(root)).toBe("Nobody offers it");
});

test("the name of a template needs a version", () => {
  expect(() => defineTemplate("flow.node")).toThrow('"flow.node"');
});
