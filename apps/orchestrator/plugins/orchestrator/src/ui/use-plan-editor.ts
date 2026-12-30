import { computed, reactive, shallowRef, watch, type ComputedRef, type ShallowRef } from "vue";
import { createUndo, freePlace, useDrawingView, type DrawingActions, type DrawingEnd, type DrawingLine, type DrawingNode, type DrawingView, type Place as At } from "@f1/sdk/vue";
import { person, type TeamPlan } from "../types/own-types.ts";
import { isSamePlan, placeNames, problemsIn } from "../types/team-plan.ts";
import { addAgent, arranged, copyAgents, copyDistance, emptyPlan, lineKey, link, moveAgents, removeParts, whyNoLine, withPlaces } from "./edit-plan.ts";

/** In pixels, on the grid. */
export const agentSize = { width: 220, height: 60 };
/** What is dragged from the list of agent definitions: the ID of one. */
export const agentData = "application/x-f1-agent-definition";

/** The plan of a team while somebody changes it. Get one with `usePlanEditor`. */
export interface PlanEditor {
  readonly plan: ComputedRef<TeamPlan>;
  readonly names: ComputedRef<ReadonlyMap<string, string>>;
  readonly view: DrawingView;
  readonly lines: ComputedRef<readonly DrawingLine[]>;
  readonly actions: DrawingActions;
  /** The keys of the agents and lines that are selected. */
  readonly selection: ShallowRef<ReadonlySet<string>>;
  readonly steps: { readonly canUndo: boolean; readonly canRedo: boolean };
  /** Whether it differs from what is saved. */
  readonly isChanged: ComputedRef<boolean>;
  /** The saved one was changed by somebody else meanwhile. */
  readonly isBehind: ComputedRef<boolean>;
  /** What must be corrected before it can be saved. */
  readonly problems: ComputedRef<readonly string[]>;
  /** Every change goes through here. Those with the same `group` that follow quickly are one step to undo. */
  change(next: TeamPlan, group?: string): void;
  /** Puts a new agent in the drawing and selects it. Without a place, it comes where the user looks. */
  add(definition: string, at?: At): void;
  copySelected(): void;
  arrange(): void;
}

export interface PlanEditorOptions {
  /** `undefined` for a team definition that is not made yet. */
  saved(): TeamPlan | undefined;
  /** The name of an agent definition. */
  nameOf(definition: string): string | undefined;
  /** What is selected first, as the address says. */
  readonly selected?: string;
}

/** Call it in `setup`. */
export function usePlanEditor({ saved, nameOf, selected }: PlanEditorOptions): PlanEditor {
  const onServer = computed(() => withPlaces(saved() ?? emptyPlan));
  /** What the changes are based on. */
  const base = shallowRef(onServer.value);
  const undo = createUndo(base.value);
  const current = shallowRef(base.value);
  /** The plan while something in it is being moved, which is a change only when the user lets go. */
  const dragged = shallowRef<TeamPlan>();
  const plan = computed(() => dragged.value ?? current.value);
  const steps = reactive({ canUndo: false, canRedo: false });
  const selection = shallowRef<ReadonlySet<string>>(new Set(selected ? [selected] : []));
  const names = computed(() => placeNames(plan.value, nameOf));

  function show() {
    current.value = undo.current;
    Object.assign(steps, { canUndo: undo.canUndo, canRedo: undo.canRedo });
    const parts = new Set([person, ...current.value.places.map(({ key }) => key), ...current.value.lines.map(lineKey)]);
    if ([...selection.value].some((key) => !parts.has(key))) selection.value = new Set([...selection.value].filter((key) => parts.has(key)));
  }
  function change(next: TeamPlan, group?: string) {
    undo.change(next, group);
    show();
  }
  const isSame = (first: TeamPlan, second: TeamPlan) => JSON.stringify(first) === JSON.stringify(second);
  const isChanged = computed(() => !isSame(current.value, base.value));
  watch(onServer, (now, before) => {
    if (isSame(now, before)) return;
    // What was saved here comes back, and the steps before it can still be undone.
    if (isSame(now, current.value)) base.value = now;
    else if (!isChanged.value) {
      base.value = now;
      undo.reset(now);
      show();
    }
  });

  /** From whichever end the line is drawn, work goes from the output to the input. */
  const inOrder = (first: DrawingEnd, second: DrawingEnd) => (first.port === "out" ? [first.node, second.node] : [second.node, first.node]) as [string, string];
  const nodes = computed((): DrawingNode[] => {
    const node = (id: string, title: string, { x, y }: At, isWrong: boolean): DrawingNode => {
      const middle = y + agentSize.height / 2;
      const output = { id: "out", side: "output", x: x + agentSize.width, y: middle } as const;
      return { id, title, x, y, ...agentSize, isWrong, ports: id === person ? [output] : [{ id: "in", side: "input", x, y: middle }, output] };
    };
    return [node(person, "You", plan.value.personAt!, false), ...plan.value.places.map(({ key, definition, at }) => node(key, names.value.get(key)!, at!, nameOf(definition) === undefined))];
  });
  const view = useDrawingView({
    nodes: () => nodes.value,
    isReady: () => true,
    whyNot(first, second) {
      if (first.port === second.port) return first.port === "out" ? "A line ends at the left side of an agent" : "A line begins at the right side of an agent";
      return whyNoLine(plan.value, ...inOrder(first, second));
    },
    link: (first, second) => change(link(plan.value, ...inOrder(first, second))),
  });

  let copied: ReadonlySet<string> = new Set();
  let times = 0;
  function paste(keys: ReadonlySet<string>, distance: number) {
    // One that has been removed since then cannot be copied any more.
    const result = copyAgents(current.value, keys, distance);
    if (result.keys.length === 0) return;
    change(result.plan);
    selection.value = new Set(result.keys);
  }
  function add(definition: string, at?: At) {
    const { x, y } = at ?? view.middle();
    const corner = { x: x - agentSize.width / 2, y: y - agentSize.height / 2 };
    const { plan: next, key } = addAgent(current.value, definition, nameOf(definition) ?? "agent", at ? corner : freePlace(corner, agentSize, nodes.value));
    change(next);
    selection.value = new Set([key]);
  }

  return {
    plan,
    names,
    view,
    lines: computed(() => plan.value.lines.map(({ from, to }) => ({ id: lineKey({ from, to }), from: { node: from, port: "out" }, to: { node: to, port: "in" }, colour: "var(--f1-border)" }))),
    selection,
    steps,
    isChanged,
    isBehind: computed(() => isChanged.value && !isSamePlan(onServer.value, base.value)),
    problems: computed(() => problemsIn(plan.value, nameOf)),
    change,
    add,
    copySelected: () => paste(selection.value, copyDistance),
    arrange() {
      change(arranged(current.value));
      view.showAll();
    },
    actions: {
      move: ({ x, y }) => void (dragged.value = moveAgents(current.value, selection.value, x, y)),
      // Their size says nothing.
      resize() {},
      letGo() {
        const moved = dragged.value;
        dragged.value = undefined;
        if (moved && !isSame(moved, current.value)) change(moved);
      },
      moveBy: (x, y) => change(moveAgents(current.value, selection.value, x, y), "move"),
      removeSelected: () => change(removeParts(current.value, selection.value)),
      copy() {
        copied = selection.value;
        times = 0;
      },
      paste: () => paste(copied, ++times * copyDistance),
      undo() {
        undo.undo();
        show();
      },
      redo() {
        undo.redo();
        show();
      },
      drop(data, place) {
        const definition = data.getData(agentData);
        if (definition) add(definition, place);
      },
    },
  };
}
