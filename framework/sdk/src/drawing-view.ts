import { computed, shallowRef, watch, type ComputedRef, type ShallowRef } from "vue";
import { cameraAt, seenIn, showingAll, toDrawing, zoomed, type Box, type Camera, type Place, type Seen } from "./drawing-geometry.ts";

/** One end of a line: a port of a node. */
export interface DrawingEnd {
  readonly node: string;
  readonly port: string;
}

/** Where a line can begin or end. */
export interface DrawingPort extends Place {
  /** Unique in the node. What is shown for it has it in `data-port`. */
  readonly id: string;
  readonly side: "input" | "output";
  /** Of the line that is drawn from it, such as `var(--f1-event)`. */
  readonly colour?: string;
  readonly style?: LineStyle;
}
export type LineStyle = "solid" | "dashed" | "dotted" | "thick";

/** A node as far as the drawing area knows it. */
export interface DrawingNode extends Box {
  readonly id: string;
  /** What a screen reader reads. */
  readonly title: string;
  readonly ports: readonly DrawingPort[];
  readonly canResize?: boolean;
  /** It has a red edge. */
  readonly isWrong?: boolean;
}

export interface DrawingLine {
  readonly id: string;
  readonly from: DrawingEnd;
  readonly to: DrawingEnd;
  readonly colour?: string;
  readonly style?: LineStyle;
  /** What is wrong with it. It is then red. */
  readonly problem?: string;
  /** When it carried something. It lights up for a moment each time this changes. */
  readonly carriedAt?: number;
  /** Whether it carries something now, as a stream does for a while. It is lit up for as long as that. */
  readonly isActive?: boolean;
}

/** A part of the drawing that is marked behind the nodes, with a title, such as what runs in the same process. One can be inside another, which then comes first. */
export interface DrawingRegion extends Box {
  readonly id: string;
  readonly title: string;
}

/** A line that is being drawn, from a port to wherever the pointer is. */
export interface Linking {
  readonly end: DrawingEnd;
  readonly side: DrawingPort["side"];
  /** In the drawing. */
  readonly pointer: Place;
  /** The port that it would be linked to when the user lets go. */
  readonly target?: DrawingEnd;
  /** Why the port that the pointer is over cannot be linked. */
  readonly reason?: string;
}

export interface DrawingViewOptions {
  nodes(): readonly DrawingNode[];
  /** Whether it is known what there is, so that all of it can be shown. */
  isReady(): boolean;
  /** Why the two ports cannot be linked, in words, whichever of them is the output. */
  whyNot(first: DrawingEnd, second: DrawingEnd): string | undefined;
  link(first: DrawingEnd, second: DrawingEnd): void;
}

/**
 * What is seen of a drawing, and the line that is being drawn in it. It belongs to the editor, which gives it to its `DrawingArea`. The editor needs it too, such as
 * for the address and to put something new where the user looks. Make one with `useDrawingView`.
 */
export interface DrawingView {
  readonly nodes: ComputedRef<readonly DrawingNode[]>;
  readonly camera: ShallowRef<Camera>;
  /** Whether the drawing has been shown, which it is as soon as it is known what there is and how large the window is. */
  readonly isShown: Readonly<ShallowRef<boolean>>;
  /** Which part of the drawing is seen, or `undefined` for all of it. */
  readonly seen: ComputedRef<Seen | undefined>;
  /** Shows a part of the drawing, or all of it, also when it is not known yet what there is. */
  see(place: Seen | undefined): void;
  showAll(): void;
  /** Brings these nodes into view. */
  show(ids: ReadonlySet<string>): void;
  /** `fixed` is a place in the window that stays where it is, and otherwise the middle does. */
  zoomBy(factor: number, fixed?: Place): void;
  zoomTo(zoom: number): void;
  /** In the drawing, what is in the middle of the window. */
  middle(): Place;
  /** Of the part of the page where the drawing is. What is in the middle stays there, such as when a phone is turned. */
  setWindowSize(size: Pick<Box, "width" | "height">): void;
  readonly linking: ShallowRef<Linking | undefined>;
  /** While a line is drawn: why each port cannot be its other end, by `endKey`, or `undefined` for one that can. */
  readonly reasons: ComputedRef<ReadonlyMap<string, string | undefined> | undefined>;
  /** Begins a line at the port, or ends the one that was begun, as a click on a port does. Returns whether one was begun. */
  choosePort(end: DrawingEnd): boolean;
  /** Links what is being drawn to its target, if it has one, and ends it. */
  finishLinking(): void;
}

export const endKey = ({ node, port }: DrawingEnd): string => `${node}:${port}`;

/** Call it in an effect scope, such as in `setup`. */
export function useDrawingView({ nodes: findNodes, isReady, whyNot, link }: DrawingViewOptions): DrawingView {
  const nodes = computed(findNodes);
  const camera = shallowRef<Camera>({ x: 0, y: 0, zoom: 1 });
  const windowSize = shallowRef({ width: 0, height: 0 });
  /** The camera that shows all, for as long as the user has not moved it. */
  const showingWhole = shallowRef<Camera>();
  const isShown = shallowRef(false);
  /** What is to be seen first. Without it, that is all. */
  let first: Seen | undefined;

  const middleOfWindow = () => ({ x: windowSize.value.width / 2, y: windowSize.value.height / 2 });
  const showAll = () => void (camera.value = showingWhole.value = showingAll(nodes.value, windowSize.value));
  function see(place: Seen | undefined) {
    if (!isShown.value) first = place;
    else if (place) camera.value = cameraAt(place, windowSize.value);
    else showAll();
  }
  watch(
    () => isReady() && windowSize.value.width > 0,
    (can) => {
      if (!can || isShown.value) return;
      isShown.value = true;
      see(first);
    },
  );

  const linking = shallowRef<Linking>();
  const beginning = computed(() => linking.value?.end);
  const reasons = computed(() => {
    const end = beginning.value;
    return end && new Map(nodes.value.flatMap(({ id, ports }) => ports.map((port): [string, string | undefined] => [endKey({ node: id, port: port.id }), whyNot(end, { node: id, port: port.id })])));
  });

  return {
    nodes,
    camera,
    isShown,
    seen: computed(() => (camera.value === showingWhole.value ? undefined : seenIn(camera.value, windowSize.value))),
    see,
    showAll,
    show: (ids) => void (camera.value = showingAll(nodes.value.filter(({ id }) => ids.has(id)), windowSize.value)),
    zoomBy: (factor, fixed = middleOfWindow()) => void (camera.value = zoomed(camera.value, camera.value.zoom * factor, fixed)),
    zoomTo: (zoom) => void (camera.value = zoomed(camera.value, zoom, middleOfWindow())),
    middle: () => toDrawing(camera.value, middleOfWindow()),
    setWindowSize(size) {
      const before = windowSize.value;
      const isWhole = camera.value === showingWhole.value;
      if (before.width > 0) camera.value = cameraAt(seenIn(camera.value, before), size);
      if (isWhole) showingWhole.value = camera.value;
      windowSize.value = size;
    },
    linking,
    reasons,
    choosePort(end) {
      const begun = linking.value?.end;
      if (begun) {
        // One that does not match says why, and the user can choose another. The same one again ends it.
        const isSame = endKey(begun) === endKey(end);
        if (!isSame && whyNot(begun, end) !== undefined) return false;
        linking.value = undefined;
        if (!isSame) link(begun, end);
        return false;
      }
      const port = nodes.value.find(({ id }) => id === end.node)?.ports.find(({ id }) => id === end.port);
      if (port) linking.value = { end, side: port.side, pointer: { x: port.x, y: port.y } };
      return port !== undefined;
    },
    finishLinking() {
      const { end, target } = linking.value ?? {};
      linking.value = undefined;
      if (end && target) link(end, target);
    },
  };
}
