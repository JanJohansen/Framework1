import type { Client } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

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
  drawing(which: "draft" | "deployed"): Promise<SavedDrawing>;
  untilDeployed(): Promise<void>;
  /** Until the draft is on the server. */
  untilSaved(): Promise<void>;
  untilLinks(count: number): Promise<void>;
  /** Makes a flow at the top of the tree, which is then open. */
  create(name: string): Promise<void>;
  /** Puts something in the drawing from its tab on the left, with a click. */
  add(tab: "Blocks" | "Objects", title: string): Promise<void>;
  /** Draws a link with the mouse. */
  link(from: string, to: string): Promise<void>;
}

export interface SavedDrawing {
  nodes: { id: string; x: number; y: number; name?: string; settings?: object }[];
  links: { id: string; from: object; to: object }[];
}

export const node = (title: string) => `[data-node][aria-label="${title}"]`;
export const port = (title: string, address: string) => `${node(title)} [data-port="${address}"]`;

export async function startFlowHome(): Promise<FlowHome> {
  const home = await startTestHome();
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
  await waitForEntries(page, 3);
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
    drawing: async (which) => ((await wall.get(`flow/hall-light:outputs.${which}`)) as { value: SavedDrawing }).value,
    untilDeployed: () => untilStatus("Deployed"),
    untilSaved: () => untilStatus("Not deployed"),
    untilLinks: (count) => page.waitUntil(`${count} links`, `document.querySelectorAll("[data-link]").length === ${count}`),
    async create(name) {
      await page.click(".tree .new button", "+ Flow");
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
