import type { Client } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome, type TestHomeOptions } from "./home.ts";

/** What the tests of the flow editor share: a home with a wall button and a desk lamp, and the page with the flows open. */
export interface FlowHome {
  readonly home: TestHome;
  readonly page: Page;
  /** The client with the button and the lamp, which is also an administrator. */
  readonly wall: Client;
  readonly button: { emit(output: string, data?: unknown): void };
  /** What the lamp has been asked for. */
  readonly asked: unknown[];
  count(selector: string): Promise<number>;
  placeOf(selector: string): Promise<{ x: number; y: number }>;
  /** What the server has of the flow `hall-light`. */
  flowGraph(which: "draft" | "deployed"): Promise<SavedFlowGraph>;
  untilDeployed(): Promise<void>;
  /** Until the draft is on the server. */
  untilSaved(): Promise<void>;
  untilLinks(count: number): Promise<void>;
  /** Makes a flow at the top of the tree, which is then open. */
  create(name: string): Promise<void>;
  /** Puts something in the flow graph from its tab on the left, with a click. */
  add(tab: "Blocks" | "Objects", title: string): Promise<void>;
  /** Draws a link with the mouse. */
  link(from: string, to: string): Promise<void>;
}

export interface SavedFlowGraph {
  nodes: { id: string; x: number; y: number; name?: string; settings?: object; shown?: string[]; hidden?: string[] }[];
  links: { id: string; from: object; to: object }[];
}

export const node = (title: string) => `[data-node][aria-label="${title}"]`;
/** The code of a script as the editor shows it. It draws only the lines that can be seen, in any order, and a space as one that does not break. */
export const shownCode = `[...document.querySelectorAll(".monaco-editor .view-line")].sort((one, other) => parseFloat(one.style.top) - parseFloat(other.style.top)).map((line) => line.textContent.replaceAll("\\u00a0", " ")).join("\\n")`;

/** Waits until the editor has code that this is a part of. */
export const waitForCode = (page: Page, part: string) => page.waitUntil(`the code ${part}`, `${shownCode}.includes(${JSON.stringify(part)})`);

/** Selects all that a script has, and pastes something else, since typing would also make the brackets that the editor adds by itself. */
export async function writeCode(page: Page, code: string): Promise<void> {
  await page.click(".monaco-editor .overflow-guard");
  // The keys would otherwise be those of the flow graph.
  await page.waitUntil("the code to have the focus", `!!document.activeElement.closest(".monaco-editor")`);
  await page.press("a", "Control");
  await pasteCode(page, code);
}

/** Pastes where the cursor is. */
export async function pasteCode(page: Page, code: string): Promise<void> {
  await page.evaluate(`(() => { const clipboardData = new DataTransfer(); clipboardData.setData("text/plain", ${JSON.stringify(code)}); document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true })); })()`);
}

/** Opens a tab of the panel at the right, such as Node. It stays open when another node that has it is selected. */
export const openPanelTab = (page: Page, name: string) => page.click(".details [role=tab]", name);
/** The checkbox in the panel that says whether the node shows a port, such as `On, output`. */
export const shownBox = (label: string) => `.details input[type=checkbox][aria-label="${label}"]`;

/** Changes the name of what is selected, in the headline of the panel. */
export async function renameSelected(page: Page, what: "node" | "flow", name: string): Promise<void> {
  await page.click(`[aria-label="Change the name of the ${what}"]`);
  await page.type(`[aria-label="Name of the ${what}"]`, name);
  await page.press("Enter");
}

export const port = (title: string, address: string) => `${node(title)} [data-port="${address}"]`;

export async function startFlowHome(options?: TestHomeOptions): Promise<FlowHome> {
  const home = await startTestHome(options);
  const asked: unknown[] = [];
  const wall = await home.connectAdministrator("wall");
  const on = { portType: "state", valueType: "boolean@1" };
  const button = wall.announce("button", { type: ["button@1"], name: "Wall button", definition: { outputs: { pressed: { portType: "event" }, held: on, warmth: { portType: "state", valueType: "number@1" } } } } as never) as never;
  const lamp = wall.announce("lamp", {
    type: ["lamp@1"],
    name: "Desk lamp",
    definition: { inputs: { on, text: { portType: "state", valueType: "string@1" }, a: on, b: on }, outputs: { on } },
    onInput: { on: (value: boolean) => (asked.push(value), lamp.patch({ outputs: { on: { value } } })) },
  } as never) as { patch(change: object): void };
  const page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
  await page.resize(1440, 860);
  await page.click("nav a", "Flows");
  const untilStatus = (what: string) => page.waitUntil(`the flow to be "${what}"`, `document.querySelector(".toolbar .status")?.textContent === ${JSON.stringify(what)}`);
  return {
    home,
    page,
    wall,
    button,
    asked,
    count: (selector) => page.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`),
    placeOf: (selector) => page.evaluate(`(({ x, y }) => ({ x, y }))(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect())`),
    flowGraph: async (which) => ((await wall.get(`flow/hall-light:outputs.${which}`)) as { value: SavedFlowGraph }).value,
    async untilDeployed() {
      await untilStatus("Deployed");
      // The status changes before what ran earlier has stopped, and that would still get what a test does next.
      await page.waitUntilGone('.toolbar [aria-busy="true"]');
    },
    untilSaved: () => untilStatus("Not deployed"),
    untilLinks: (count) => page.waitUntil(`${count} links`, `document.querySelectorAll("[data-link]").length === ${count}`),
    async create(name) {
      await page.click(".tree .new button", "New flow");
      await page.type('[aria-label="Name of the new flow"]', name);
      await page.click(".tree form button", "Create");
      await page.waitFor("header", name);
    },
    async add(tab, title) {
      await page.click("[role=tab]", tab);
      await page.type(".left-panel input[type=search]", title);
      await page.click(".left-panel .entry", title);
      await page.type(".left-panel input[type=search]", " ");
    },
    async link(from, to) {
      await page.holdMouse(from);
      await page.moveMouse(to);
      await page.letGoOfMouse();
    },
  };
}
