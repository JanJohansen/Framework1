import { createRenderer, type App, type Component } from "vue";

/** An element on a page that exists only in memory. */
export interface TestNode {
  text: string;
  /** What has been set on it, such as its class. */
  attributes: Record<string, unknown>;
  children: TestNode[];
  parent: TestNode | null;
}

function createNode(text = ""): TestNode {
  return { text, attributes: {}, children: [], parent: null };
}

function detach(node: TestNode) {
  const siblings = node.parent?.children;
  siblings?.splice(siblings.indexOf(node), 1);
  node.parent = null;
}

/** Vue's own renderer, which draws to `TestNode` instead of to a browser. */
const { createApp } = createRenderer<TestNode, TestNode>({
  createElement: () => createNode(),
  createText: createNode,
  createComment: () => createNode(),
  insert(node, parent, anchor) {
    detach(node);
    const index = anchor ? parent.children.indexOf(anchor) : parent.children.length;
    parent.children.splice(index, 0, node);
    node.parent = parent;
  },
  remove: detach,
  setText(node, text) {
    node.text = text;
  },
  setElementText(node, text) {
    node.children = [];
    node.text = text;
  },
  parentNode: ({ parent }) => parent,
  nextSibling: (node) => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
  patchProp(node, name, _before, value) {
    node.attributes[name] = value;
  },
});

/** Makes an app, and the element to mount it in. */
export function createTestApp(component: Component): { app: App<TestNode>; root: TestNode } {
  return { app: createApp(component), root: createNode() };
}

export function textOf({ text, children }: TestNode): string {
  return text + children.map(textOf).join("");
}
