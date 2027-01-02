import { computed, onScopeDispose, reactive, ref, shallowReactive, shallowRef, watch } from "vue";
import { F1Error, standardTypeOf, whyNotLinked, type LinkableOutput, type LinkableTarget, type LiveObject, type Scope, type Subscription } from "@f1/sdk";
import { chosenLook, createUndo, freePlace, grid, looksFor, useDrawingView, type AvailableFill, type DrawingActions, type DrawingNode, type Look, type Place, type Seen } from "@f1/sdk/vue";
import { portsOfBlock } from "../types/block-ports.ts";
import type { Settings } from "../types/block-types.ts";
import { changeType } from "../types/change-type.ts";
import { emptyFlowGraph, isBlock, isSameData, type DrawnEnd, type DrawnLink, type DrawnNode, type FlowGraph } from "../types/flow-graph.ts";
import { contentOf, isScript } from "../types/script-types.ts";
import { addLink, addNode, changeNode, changeSetting, changeValue, copyParts, hideAllUnlinked, moveNodes, pasteParts, removeParts, resizeNode, type NewNode } from "./edit-flow-graph.ts";
import { newNodes } from "./new-nodes.ts";
import { isFollowed, placeOfPort, portOf, takesOnlyOne, viewOf, type NodeLayout, type NodeView, type PortView } from "./node-view.ts";
import { definitionAt, fittingPorts, replaceObject, type Ports, type Replacement } from "./replace-object.ts";
import { createScriptMistakes, type Mistake } from "./script-mistakes.ts";
import { useKnownObjects } from "./use-known-objects.ts";
import { useRights } from "./use-rights.ts";
import type { ScriptTypes } from "./use-script-types.ts";
import { useValueTypes } from "./use-value-types.ts";

/** In milliseconds. How long the user must pause before the draft is saved. */
const savePause = 500;

export type Editor = ReturnType<typeof useEditor>;

/**
 * One flow that is open in the editor: its flow graph with all that a user can do to it, what is selected, what is seen, and what the objects in it say
 * right now. What the user changes is saved as the draft of the flow by itself, and nothing runs until `deploy`. Call it in an effect
 * scope of its own for each flow, which ends it. `page` is what the view got from `useF1`, `types` the script types, which all flows share, and `fills` what
 * the plugins have made for nodes.
 */
export function useEditor(flowId: string, page: Scope, types: ScriptTypes, fills: () => readonly AvailableFill[]) {
  const f1 = page.scope();
  onScopeDispose(f1.close);
  const flow = f1.subscribe(flowId) as Subscription<LiveObject | undefined>;
  /** The nodes and links that the flow has made, which exist only for what is deployed. */
  const made = f1.subscribe({ tags: { flow: flowId } }, ["outputs", "inputs"]);
  const rights = useRights(f1);
  const findValueType = useValueTypes(f1);

  const isLoaded = ref(false);
  const isConnected = computed(() => f1.connection === "connected" && flow.data?.online === true);
  const { mayEdit } = rights;
  const canEdit = computed(() => mayEdit.value && isConnected.value);
  const deployed = computed(() => flow.data?.outputs.deployed?.value as FlowGraph | undefined);
  const draft = computed(() => flow.data?.outputs.draft?.value as FlowGraph | undefined);
  /** Whoever can only look sees what runs. */
  const onServer = computed(() => (mayEdit.value ? (draft.value ?? deployed.value) : (deployed.value ?? draft.value)) ?? emptyFlowGraph);

  // The flow graph, which is changed here first and then saved.
  const undo = createUndo<FlowGraph>(emptyFlowGraph);
  const flowGraph = shallowRef<FlowGraph>(emptyFlowGraph);
  const steps = reactive({ canUndo: false, canRedo: false });
  const selection = shallowRef<ReadonlySet<string>>(new Set());
  /** The flow graph while something in it is being moved, which is a change only when the user lets go. */
  const dragged = shallowRef<FlowGraph>();
  const shown = computed(() => dragged.value ?? flowGraph.value);
  /** What the user is told, such as why something could not be saved. */
  const notice = ref("");

  /** The version of the draft that this is based on. */
  let version = 0;
  /** Whether the server is changing the flow because this user has asked it to. */
  let isMyChange = false;
  /** While the draft is being saved: whether all of it was. */
  let running: Promise<boolean> | undefined;
  const isUnsaved = ref(false);
  /** The same as `running`, for what is to happen when it is over. */
  const isSaving = ref(false);
  let saving: ReturnType<typeof setTimeout> | undefined;

  function show(next: FlowGraph) {
    flowGraph.value = next;
    Object.assign(steps, { canUndo: undo.canUndo, canRedo: undo.canRedo });
    const parts = new Set([...next.nodes, ...next.links].map(({ id }) => id));
    if ([...selection.value].some((id) => !parts.has(id))) selection.value = new Set([...selection.value].filter((id) => parts.has(id)));
  }

  /** Every change goes through here. Those with the same `group` that follow quickly are one step to undo. */
  function change(next: FlowGraph, group?: string) {
    if (!canEdit.value || next === flowGraph.value) return;
    undo.change(next, group);
    changed();
  }
  function changed() {
    show(undo.current);
    notice.value = "";
    isUnsaved.value = true;
    clearTimeout(saving);
    saving = setTimeout(save, savePause);
  }

  /** Finished when everything has been saved, also what is changed meanwhile, or with `false` when that is not possible. */
  function save(): Promise<boolean> {
    clearTimeout(saving);
    if (running) return running;
    isSaving.value = true;
    return (running = saveAll().finally(() => {
      running = undefined;
      isSaving.value = false;
    }));
  }
  async function saveAll(): Promise<boolean> {
    while (isUnsaved.value) {
      const sent = flowGraph.value;
      try {
        version = (await f1.call(`${flowId}:calls.saveDraft`, { flowGraph: sent, basedOn: version })) as number;
        isUnsaved.value = flowGraph.value !== sent;
      } catch (error) {
        if (error instanceof F1Error && error.code === "conflict") {
          isUnsaved.value = false;
          takeOver("The flow was changed in another window at the same time, and what it has now is shown here. Your last change is gone");
        } else notice.value = `The draft could not be saved: ${(error as Error).message}`;
        return false;
      }
    }
    return true;
  }
  watch(isConnected, (isThere) => isThere && void save());

  /** Shows what the server has, and forgets the steps, which were about something else. */
  function takeOver(text: string) {
    version = (flow.data?.outputs.draftVersion?.value as number | undefined) ?? 0;
    undo.reset(onServer.value);
    show(onServer.value);
    notice.value = text;
  }

  const isAnswered = ref(false);
  Promise.all([flow.ready, rights.ready, types.ready]).then(() => (isAnswered.value = true));
  watch(
    // Also when everything has been saved, since what the server has can have changed meanwhile, such as when the page became so narrow that it shows what runs.
    [onServer, () => Number(flow.data?.outputs.draftVersion?.value ?? 0), isAnswered, isSaving],
    ([latest, latestVersion]) => {
      if (!isAnswered.value) return;
      const isFirst = !isLoaded.value;
      isLoaded.value = true;
      // What is changed here is compared when it is saved, and what is on its way can be older than what has been saved.
      if (!isFirst && (isUnsaved.value || running || latestVersion < version)) return;
      const isFromOthers = !isFirst && !isMyChange && mayEdit.value && latestVersion > version;
      if (isFirst || !isSameData(latest, flowGraph.value)) takeOver(isFromOthers ? "The flow has been changed in another window" : "");
      version = latestVersion;
    },
    { immediate: true },
  );
  // What was changed last must not be lost when the user goes somewhere else.
  const saveNow = () => void save();
  window.addEventListener("pagehide", saveNow);
  onScopeDispose(() => {
    window.removeEventListener("pagehide", saveNow);
    saveNow();
  });

  const isBusy = ref(false);
  /** A flow with scripts can take some seconds. */
  const isDeploying = ref(false);
  /** Asks the flow for something, after the draft has been saved, and tells what went wrong. */
  async function ask(call: string, given: Record<string, unknown> = {}): Promise<boolean> {
    isBusy.value = true;
    isDeploying.value = call === "deploy";
    notice.value = "";
    try {
      if (!(await save())) return false;
      await f1.call(`${flowId}:calls.${call}`, given);
      return true;
    } catch (error) {
      notice.value = (error as Error).message;
      return false;
    } finally {
      isBusy.value = isDeploying.value = false;
    }
  }

  const known = useKnownObjects(f1, () => flowGraph.value.nodes.flatMap((node) => (isBlock(node) ? [] : [node.object])));
  /** The nodes whose ports are all shown, until the flow is opened again. */
  const open = reactive(new Set<string>());
  const hidesUnlinked = computed(() => shown.value.hidesUnlinked === true);
  /** What the looks have done to their nodes, by the IDs of those. */
  const layouts = shallowReactive(new Map<string, NodeLayout>());
  const views = computed(() => new Map(shown.value.nodes.map((node): [string, NodeView] => [node.id, viewOf(node, shown.value, isBlock(node) ? undefined : known.get(node.object), !hidesUnlinked.value && open.has(node.id), types.find, layouts.get(node.id))])));

  /** Why the two ports cannot be linked, in words, whichever of them is the output. */
  function whyNot(first: DrawnEnd, second: DrawnEnd): string | undefined {
    const [one, other] = [first, second].map(({ node, port }) => portOf(views.value.get(node), port));
    if (!one?.definition || !other?.definition) return "The port is not there right now";
    if (one.side === other.side) return one.side === "output" ? "Both are outputs" : "Both are inputs";
    const [output, target, targetEnd] = one.side === "output" ? [one, other, second] : [other, one, first];
    const reason = whyNotLinked(output.definition as LinkableOutput, target.definition as LinkableTarget, findValueType) ?? refusalOf(targetEnd, output);
    const isOnlyValueMissing = reason !== undefined && output.portType === "event" && output.valueType === undefined && target.portType === "state";
    return isOnlyValueMissing ? `${reason}. A “Set value” block between them can send one` : reason;
  }

  /** What the block itself has against the output, although the types match. */
  function refusalOf(end: DrawnEnd, { valueType }: PortView): string | undefined {
    const node = nodeAt(end);
    const type = node && isBlock(node) ? types.find(node.type) : undefined;
    if (!type?.refuses || !end.port.startsWith("inputs.")) return undefined;
    let base: unknown = valueType;
    // A value type of a plugin counts as what it is based on.
    for (let depth = 0; depth < 10 && typeof base === "string" && findValueType(base) !== undefined; depth++) base = findValueType(base);
    return type.refuses(standardTypeOf(base).type);
  }

  /** The ports of a node, as far as they are known. Those of a device that is gone are in the flow graph when it came from a file. */
  function portsOfNode(node: DrawnNode): Ports | undefined {
    if (!isBlock(node)) return known.get(node.object)?.described ?? node.described?.definition;
    const type = types.find(node.type);
    return type && (portsOfBlock(type, node, shown.value, "drawn") as Ports);
  }
  const nodeAt = ({ node }: DrawnEnd) => shown.value.nodes.find(({ id }) => id === node);
  /** Whether the node has no such port, such as after its device was replaced by one without it. The file of a flow can be from before the errors were described. */
  function isPortGone(end: DrawnEnd): boolean {
    const node = nodeAt(end);
    const ports = node && portsOfNode(node);
    return ports !== undefined && end.port !== "outputs.error" && definitionAt(ports, end) === undefined;
  }

  const portTypeOf = ({ from }: DrawnLink) => portOf(views.value.get(from.node), from.port)?.portType ?? "state";

  const area = useDrawingView({
    nodes: () => shown.value.nodes.map((node) => drawnNode(node, views.value.get(node.id)!)),
    isReady: () => isLoaded.value,
    whyNot,
    link,
  });
  const drawnNode = (node: DrawnNode, view: NodeView): DrawingNode => ({
    id: node.id, x: view.x, y: view.y, width: view.width, height: view.height,
    title: view.title,
    ports: [...view.inputs, ...view.outputs].map(({ address, side, portType }) => ({ id: address, side, ...placeOfPort(view, address)!, colour: `var(--f1-${portType})`, style: portType === "event" ? "dashed" : "solid" })),
    canResize: true,
    isWrong: problemOf(node) !== undefined,
  });
  function link(first: DrawnEnd, second: DrawnEnd) {
    if (whyNot(first, second) !== undefined) return;
    const [from, to] = portOf(views.value.get(first.node), first.port)?.side === "output" ? [first, second] : [second, first];
    change(addLink(flowGraph.value, from, to, takesOnlyOne(portOf(views.value.get(from.node), from.port)?.portType, portOf(views.value.get(to.node), to.port)?.definition), (link) => isFollowed(portTypeOf(link))));
  }
  /** The node or link that is to be brought into view, a link with both of its nodes. */
  const wanted = shallowRef<string>();
  const wantedNodes = computed(() => {
    const link = flowGraph.value.links.find(({ id }) => id === wanted.value);
    return flowGraph.value.nodes.filter(({ id }) => (link ? id === link.from.node || id === link.to.node : id === wanted.value));
  });
  /** A node gets its size when it is known which ports its object has. */
  const canReveal = computed(() => wanted.value !== undefined && area.isShown.value && wantedNodes.value.every((node) => isBlock(node) || known.get(node.object)?.isLoaded === true));
  watch(
    canReveal,
    (can) => {
      if (!can) return;
      if (wantedNodes.value.length === 0) notice.value = "It is in what runs, but it has been removed from the flow graph";
      else {
        selection.value = new Set([wanted.value!]);
        area.show(new Set(wantedNodes.value.map(({ id }) => id)));
      }
      wanted.value = undefined;
    },
    // After the flow graph has been shown as a whole, which it is when it is opened.
    { flush: "post" },
  );

  const deployedLinks = computed(() => new Map(deployed.value?.links.map((link) => [link.id, link]) ?? []));
  const madeObject = (id: string) => made.data[`${flowId}/${id}`];

  /** What the link carries and what is wrong with it. One that is not deployed yet has only what can be seen from its ports. */
  function linkState(link: DrawnLink): { carried?: { value: unknown; ts: number }; problem?: string } {
    const [from, to] = [portOf(views.value.get(link.from.node), link.from.port), portOf(views.value.get(link.to.node), link.to.port)];
    const gone = [link.from, link.to].find(isPortGone);
    const mismatch = gone ? `“${views.value.get(gone.node)?.title}” has no such port` : from?.definition && to?.definition ? whyNot(link.from, link.to) : undefined;
    if (!isSameData(deployedLinks.value.get(link.id), link)) return { ...(mismatch !== undefined && { problem: mismatch }) };
    const { value, error } = madeObject(link.id)?.outputs ?? {};
    const problem = (error?.value as string[] | undefined)?.[0] ?? mismatch;
    return { ...(value?.value !== undefined && { carried: { value: value.value, ts: value.ts ?? 0 } }), ...(problem !== undefined && { problem }) };
  }

  /** The value of a port right now, for a device or for a node that is deployed. */
  function valueAt(node: DrawnNode, address: string): unknown {
    const [part, name] = address.split(".") as ["inputs" | "outputs" | "calls", string];
    if (part === "calls") return undefined;
    // What a device is asked for is not shown, since its outputs tell how it really is.
    if (!isBlock(node)) return part === "outputs" ? known.live(node.object)?.outputs[name]?.value : undefined;
    return (madeObject(node.id) as { [part: string]: Record<string, { value?: unknown }> } | undefined)?.[part]?.[name]?.value;
  }

  /** What is wrong with a node: that it cannot run as it is, or what it said last. */
  function problemOf(node: DrawnNode): string | undefined {
    const { problem } = views.value.get(node.id) ?? {};
    if (problem !== undefined) return problem;
    const errors = isBlock(node) ? madeObject(node.id)?.outputs?.error?.value : known.live(node.object)?.outputs.error?.value;
    return (errors as string[] | undefined)?.[0];
  }

  const mistakes = createScriptMistakes();
  /** What the editor of the code has found in a script. The node can run anyway. */
  function mistakeOf(node: DrawnNode): string | undefined {
    return isBlock(node) && isScript(node.type) ? mistakes.textFor(node.id, contentOf(node, types.find), editor.selectedNode.value?.id === node.id) : undefined;
  }

  /** The looks that plugins have made for the node, with the one that fits best first. */
  function looksOf(node: DrawnNode): Look[] {
    const [types, owner] = isBlock(node) ? [[node.type], "flow"] : [known.live(node.object)?.type ?? node.described?.type ?? [], node.object.slice(0, node.object.indexOf("/"))];
    return looksFor(types, owner, fills());
  }
  /** Why a look could not be shown, by the ID of the node. It counts only for that look, so choosing another one is another attempt. */
  const failedLooks = shallowReactive(new Map<string, { key: string; reason: string }>());
  const wantedLook = (node: DrawnNode) => chosenLook(looksOf(node), node.look);
  const failureOf = (node: DrawnNode, look: Look | undefined) => (look && failedLooks.get(node.id)?.key === look.key ? failedLooks.get(node.id) : undefined);

  /** Lets the server change the flow, after the draft has been saved. What comes back is then not taken for the change of somebody else. */
  async function whileChangedByMe<Result>(what: () => Promise<Result>): Promise<Result | undefined> {
    if (!(await save())) return undefined;
    isMyChange = true;
    try {
      return await what();
    } finally {
      isMyChange = false;
    }
  }

  let copied: { flowGraph: FlowGraph; times: number } | undefined;
  const select = (ids: Iterable<string>) => (selection.value = new Set(ids));

  const resized = (id: string, size: { width?: number; height?: number } | undefined) => {
    const least = views.value.get(id)?.least;
    const wanted = size && least && { ...(size.width !== undefined && { width: Math.max(size.width, least.width) }), ...(size.height !== undefined && { height: Math.max(size.height, least.height) }) };
    return resizeNode(flowGraph.value, id, wanted);
  };
  /** What the drawing area asks for. */
  const actions = {
    move: ({ x, y }) => void (dragged.value = moveNodes(flowGraph.value, selection.value, x, y)),
    resize: (id, size) => void (dragged.value = resized(id, size)),
    letGo() {
      const moved = dragged.value;
      dragged.value = undefined;
      if (moved && !isSameData(moved, flowGraph.value)) change(moved);
    },
    resetSize: (id) => change(resized(id, undefined)),
    moveBy: (x, y) => change(moveNodes(flowGraph.value, selection.value, x, y), "nudge"),
    resizeBy(x, y) {
      let result = flowGraph.value;
      for (const id of selection.value) {
        const view = views.value.get(id);
        if (view) result = resizeNode(result, id, { ...(x !== 0 && { width: Math.max(view.least.width, view.width + x) }), ...(y !== 0 && { height: Math.max(view.least.height, view.height + y) }) });
      }
      change(result, "stretch");
    },
    removeSelected: () => change(removeParts(flowGraph.value, selection.value)),
    copy() {
      const parts = copyParts(flowGraph.value, selection.value);
      if (parts.nodes.length > 0) copied = { flowGraph: parts, times: 0 };
    },
    paste() {
      if (!copied || !canEdit.value) return;
      const pasted = pasteParts(flowGraph.value, copied.flowGraph, ++copied.times * 2 * grid);
      change(pasted.flowGraph);
      select(pasted.ids);
    },
    undo() {
      if (!canEdit.value || !undo.canUndo) return;
      undo.undo();
      changed();
    },
    redo() {
      if (!canEdit.value || !undo.canRedo) return;
      undo.redo();
      changed();
    },
    /** A block or an object from the list on the left. Only that list uses this type of data. */
    drop(data, place) {
      const text = data.getData("application/x-f1-node");
      if (!text) return;
      const dropped = JSON.parse(text) as NewNode | { makes: string };
      if ("makes" in dropped) void editor.addMade(dropped.makes, place);
      else editor.add(dropped, place);
    },
    showMore: (id) => void open.add(id),
  } satisfies DrawingActions;

  const editor = {
    flowId,
    f1,
    isLoaded,
    ...rights,
    isConnected,
    canEdit,
    /** Whether the flow exists. */
    exists: computed(() => flow.data !== undefined),
    name: computed(() => flow.data?.name ?? flowId),
    isDisabled: computed(() => flow.data?.outputs.disabled?.value === true),
    isRunning: computed(() => flow.data?.outputs.running?.value === true),
    /** When an agent changed what runs, in milliseconds since 1970 in UTC, and whether something ran before that. Only there until the user has decided about it. */
    byAgent: computed(() => {
      const change = flow.data?.outputs.deployedByAgent?.value as { at: number; before?: FlowGraph } | undefined;
      return change && { at: change.at, hasBefore: change.before !== undefined };
    }),
    isDeployed: computed(() => deployed.value !== undefined),
    /** What the flow itself says is wrong, such as that a script has stopped it. */
    errors: computed(() => (flow.data?.outputs.error?.value as string[] | undefined) ?? []),
    hasDraft: computed(() => isUnsaved.value || draft.value !== undefined),
    isUnsaved,
    /** How far what is drawn is from what runs, in a few words. */
    status: computed(() => {
      const isDisabled = flow.data?.outputs.disabled?.value === true;
      const text = isUnsaved.value ? "Saving …" : draft.value !== undefined ? "Not deployed" : deployed.value !== undefined ? "Deployed" : "";
      return isDisabled ? [text, "disabled"].filter(Boolean).join(", ") : text;
    }),
    isBusy,
    isDeploying,
    notice,
    steps,
    flowGraph: shown,
    views,
    selection,
    selectedNode: computed(() => (selection.value.size === 1 ? shown.value.nodes.find(({ id }) => selection.value.has(id)) : undefined)),
    selectedLink: computed(() => (selection.value.size === 1 ? shown.value.links.find(({ id }) => selection.value.has(id)) : undefined)),
    /** What is seen of the flow graph, and the link that is being drawn. */
    area,
    actions,
    /** Shows what an address says: what is selected, and which part of the flow graph is seen. */
    goTo(selected: Iterable<string>, place: Seen | undefined) {
      wanted.value = undefined;
      select(selected);
      if (area.isShown.value) show(flowGraph.value);
      area.see(place);
    },
    known,
    open,
    hidesUnlinked,
    /** For the whole flow. Off, each node shows what has been chosen for it. */
    hideAllUnlinked: (hides: boolean) => change(hideAllUnlinked(flowGraph.value, hides)),
    whyNot,
    portTypeOf,
    linkState,
    valueAt,
    problemOf,
    mistakeOf,
    looksOf,
    /** The look to show now, or `undefined` for the default UI. */
    lookOf(node: DrawnNode): Look | undefined {
      const look = wantedLook(node);
      return failureOf(node, look) ? undefined : look;
    },
    lookFailed: (node: DrawnNode, { key }: Look, reason: string) => void failedLooks.set(node.id, { key, reason }),
    lookProblemOf(node: DrawnNode): string | undefined {
      const look = wantedLook(node);
      const failure = failureOf(node, look);
      return failure && `The look “${look!.label}” cannot be shown. ${failure.reason}`;
    },
    /** The look is saved in the flow graph, since it is about this node. The one that fits best needs no saying. */
    chooseLook(id: string, key: string) {
      failedLooks.delete(id);
      change(changeNode(flowGraph.value, id, (node) => {
        const { look: _, ...rest } = node;
        return (key === looksOf(node)[0]?.key ? rest : { ...rest, look: key }) as DrawnNode;
      }));
    },
    /** What the look of a node has done to it, or `undefined` when it is gone. */
    setLayout(id: string, layout: NodeLayout | undefined) {
      if (!layout) layouts.delete(id);
      else if (!isSameData(layouts.get(id), layout)) layouts.set(id, layout);
    },
    /** Remembers what was found in the code that the node has now. */
    setMistakes(id: string, found: readonly Mistake[]) {
      const node = flowGraph.value.nodes.find((each) => each.id === id);
      const content = node && isBlock(node) && contentOf(node, types.find);
      if (content) mistakes.set(id, content, found);
    },
    /** All ports that the node could show, also those that the user has hidden, but not those that its look has removed. */
    allPortsOf(node: DrawnNode): PortView[] {
      const { inputs, outputs } = viewOf(node, shown.value, isBlock(node) ? undefined : known.get(node.object), true, types.find, layouts.get(node.id));
      return [...inputs, ...outputs];
    },
    madeObject,
    select,
    types,
    save,
    whileChangedByMe,

    deploy: () => ask("deploy"),
    restart: () => ask("restart"),
    /** Takes back what an agent has deployed. */
    bringBack: () => whileChangedByMe(() => ask("bringBack")),
    /** Keeps it. */
    keepChange: () => ask("keepChange"),
    enable: () => ask("setDisabled", { value: false }),
    rename: (name: string) => ask("rename", { name }),
    remove: () => ask("remove"),
    async discard() {
      clearTimeout(saving);
      isUnsaved.value = false;
      await whileChangedByMe(() => ask("discardDraft"));
    },

    undo: actions.undo,
    redo: actions.redo,
    removeSelected: actions.removeSelected,

    /** Puts a new node in the flow graph and selects it. Without a place, which is the middle of it in the flow graph, it comes where there is room in what is seen. */
    add(node: NewNode, place?: Place) {
      const { width, height } = viewOf({ ...node, id: "new" } as DrawnNode, emptyFlowGraph, undefined, false, types.find);
      const wanted = place ?? area.middle();
      const corner = { x: wanted.x - width / 2, y: wanted.y - height / 2 };
      const added = addNode(flowGraph.value, { ...node, ...(place ? corner : freePlace(corner, { width, height }, [...views.value.values()])) });
      change(added.flowGraph);
      if (canEdit.value) select([added.id]);
    },
    /** Lets another plugin make an object, and puts that in the flow graph. `key` is that of the entry in `newNodes`. */
    async addMade(key: string, place?: Place) {
      const entry = newNodes.get(key);
      if (!entry || !canEdit.value) return;
      try {
        const { id, name, shown, hidden } = await entry.make();
        editor.add({ x: 0, y: 0, object: id, name, ...(shown && { shown }), ...(hidden && { hidden }) }, place);
      } catch (error) {
        notice.value = `“${entry.title}” could not be made. ${(error as Error).message}`;
      }
    },
    changeNode: (id: string, how: (node: DrawnNode) => DrawnNode, group?: string) => change(changeNode(flowGraph.value, id, how), group),
    set: (id: string, name: string, value: unknown) => change(changeSetting(flowGraph.value, id, name, value, types.find), `${id}.${name}`),
    /** Gives a script another type or version, or discards its changes. `settings` are what it differs in afterwards. */
    changeType: (id: string, typeName: string, settings: Settings = {}) => change(changeType(flowGraph.value, id, typeName, settings, types.find).flowGraph),
    /** Sets the default value of an input, or takes it away with `undefined`. */
    setDefault: (id: string, input: string, value: unknown) => change(changeValue(flowGraph.value, id, input, value), `${id}.values.${input}`),
    /** Gives a node another size, or with `undefined` the one that it has by itself. */
    resize: (id: string, size: { width?: number; height?: number } | undefined) => change(resized(id, size)),
    /** The ports that an end of the link can be moved to. */
    portsFor(link: DrawnLink, which: "from" | "to"): PortView[] {
      const [node, otherEnd] = [nodeAt(link[which]), link[which === "from" ? "to" : "from"]];
      const [ports, otherNode] = [node && portsOfNode(node), nodeAt(otherEnd)];
      const other = otherNode && definitionAt(portsOfNode(otherNode), otherEnd);
      const isTaken = (address: string) => shown.value.links.some((each) => each !== link && each.to.node === link.to.node && each.to.port === address && isFollowed(portTypeOf(each)));
      return ports && other ? fittingPorts(ports, which === "from" ? "output" : "input", other, findValueType, isTaken) : [];
    },
    moveLinkEnd: (id: string, which: "from" | "to", port: string) => change({ ...flowGraph.value, links: flowGraph.value.links.map((link) => (link.id === id ? { ...link, [which]: { ...link[which], port } } : link)) }),
    /** How many links would find no port if the nodes showed an object with these ports. */
    linksLeftBy: (ids: ReadonlySet<string>, definition: Ports) => replaceObject(flowGraph.value, ids, { object: "", definition }, portsOfNode, findValueType).left.length,
    /** Shows another object in the nodes, and moves their links to it. */
    replace(ids: ReadonlySet<string>, by: Replacement) {
      const { flowGraph: replaced, left } = replaceObject(flowGraph.value, ids, by, portsOfNode, findValueType);
      change(replaced);
      if (left.length > 0) notice.value = `${left.length === 1 ? "One link" : `${left.length} links`} found no port on “${by.name ?? by.object}”. Choose ports for what is marked, or remove it`;
    },
    /** Selects a node or a link and brings it into view, as soon as that is possible. */
    reveal: (id: string) => void (wanted.value = id),
  };
  return editor;
}
