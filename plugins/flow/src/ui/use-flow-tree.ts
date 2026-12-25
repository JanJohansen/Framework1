import { computed, reactive } from "vue";
import type { LiveObject, Scope, Subscription } from "@f1/sdk";
import { engineId } from "../types/flow-types.ts";
import { findItem, isHeading, keyOfItem, moveItem, stepOf, withFlows, type FlowTree, type TreePlace } from "../types/flow-tree.ts";
import { finder } from "./palette.ts";
import { useRemembered } from "./remembered.ts";
import type { Flows } from "./use-flows.ts";

/** What the user is in the middle of, in the tree. */
export type TreeAction =
  | { readonly do: "rename" | "remove"; readonly key: string }
  /** Something new, in a heading or at the top. */
  | { readonly do: "add"; readonly what: "flow" | "heading"; readonly inside?: string };

/** Where the item that is dragged would come, as it is shown: on a line above or below another item, or in a heading. */
export interface DropMark {
  readonly key: string;
  readonly side: "above" | "below" | "inside";
}

export type FlowTreeState = ReturnType<typeof useFlowTree>;

/** The tree of flows with all that a user can do to it. The engine has the tree, so that all browsers show the same one. Call it in `setup`. */
export function useFlowTree(f1: Scope, flows: Flows, search: () => string) {
  const engine = f1.subscribe(engineId) as Subscription<LiveObject | undefined>;
  const closed = useRemembered<string[]>("closed-headings", []);
  const tree = computed(() => withFlows((engine.data?.outputs.tree?.value ?? []) as FlowTree, [...flows.byId.value.keys()]));

  /** Only what is searched for, with the headings that it is in. A heading that is found itself shows everything in it. */
  const shown = computed(() => {
    const isFound = finder(search());
    const found = (items: FlowTree): FlowTree =>
      items.flatMap((item): FlowTree => {
        if (!isHeading(item)) return isFound(flows.byId.value.get(item.flow)!.name) ? [item] : [];
        if (isFound(item.name)) return [item];
        const inside = found(item.items);
        return inside.length > 0 ? [{ ...item, items: inside }] : [];
      });
    return search().trim() === "" ? tree.value : found(tree.value);
  });

  const state = reactive({ action: undefined as TreeAction | undefined, dragged: undefined as string | undefined, mark: undefined as DropMark | undefined, problem: "", isBusy: false });

  /** Asks an object for something, and tells what went wrong. */
  async function ask(address: string, given: Record<string, unknown> = {}): Promise<unknown> {
    state.isBusy = true;
    state.problem = "";
    try {
      const result = await f1.call(address, given);
      state.action = undefined;
      return result ?? true;
    } catch (error) {
      state.problem = (error as Error).message;
      return undefined;
    } finally {
      state.isBusy = false;
    }
  }
  const askEngine = (call: string, given: Record<string, unknown>) => ask(`${engineId}:calls.${call}`, given);

  const isOpen = (heading: string) => search().trim() !== "" || !closed.value.includes(heading);
  function setOpen(heading: string, open: boolean) {
    closed.value = [...closed.value.filter((key) => key !== heading), ...(open ? [] : [heading])];
  }

  /** Where the marked place is in the tree, or `undefined` when the item cannot go there. */
  function placeOf({ key, side }: DropMark): TreePlace | undefined {
    if (side === "inside") return { inside: key };
    const [inside, siblings] = siblingsOf(tree.value, key);
    const next = siblings[siblings.findIndex((item) => keyOfItem(item) === key) + 1];
    const before = side === "above" ? key : next && keyOfItem(next);
    return { ...(inside !== undefined && { inside }), ...(before !== undefined && { before }) };
  }

  return {
    flows,
    shown,
    isEmpty: computed(() => tree.value.length === 0),
    state,
    isOpen,
    setOpen,
    /** Opens the heading too, so that the user sees where it comes. */
    begin(action: TreeAction | undefined) {
      state.problem = "";
      state.action = action;
      if (action?.do === "add" && action.inside !== undefined) setOpen(action.inside, true);
    },
    /** Returns the ID of the flow, or the key of the heading. */
    add: (what: "flow" | "heading", name: string, inside?: string) => askEngine(what === "flow" ? "create" : "addHeading", { name, ...(inside !== undefined && { inside }) }) as Promise<string | undefined>,
    rename: (key: string, name: string) => (key.includes("/") ? ask(`${key}:calls.rename`, { name }) : askEngine("renameHeading", { heading: key, name })),
    remove: (key: string) => (key.includes("/") ? ask(`${key}:calls.remove`) : askEngine("removeHeading", { heading: key })),
    setDisabled: (flow: string, value: boolean) => ask(`${flow}:calls.setDisabled`, { value }),
    canStep: (key: string, step: "up" | "down") => stepOf(tree.value, key, step) !== undefined,
    async step(key: string, step: "up" | "down") {
      const place = stepOf(tree.value, key, step);
      if (!place) return;
      if (place.inside !== undefined) setOpen(place.inside, true);
      await askEngine("moveInTree", { item: key, ...place });
    },
    /** Shows where the dragged item would come, and returns whether it can come there. */
    aim(mark: DropMark | undefined): boolean {
      const place = mark && placeOf(mark);
      const isPossible = state.dragged !== undefined && mark?.key !== state.dragged && place !== undefined && moveItem(tree.value, state.dragged, place) !== undefined;
      state.mark = isPossible ? mark : undefined;
      return isPossible;
    },
    async drop() {
      const { dragged, mark } = state;
      state.dragged = state.mark = undefined;
      const place = mark && placeOf(mark);
      if (dragged !== undefined && place) await askEngine("moveInTree", { item: dragged, ...place });
    },
  };
}

/** The heading that the item is in, and everything in it. */
function siblingsOf(tree: FlowTree, key: string, inside?: string): [string | undefined, FlowTree] {
  if (tree.some((item) => keyOfItem(item) === key)) return [inside, tree];
  const around = tree.find((item) => isHeading(item) && findItem(item.items, key));
  return around && isHeading(around) ? siblingsOf(around.items, key, around.heading) : [inside, []];
}
