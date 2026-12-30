import { expect, test } from "bun:test";
import { boxBetween, cameraAt, createUndo, freePlace, overlaps, seenIn, showingAll, toDrawing, useDrawingView, zoomed, type DrawingEnd, type DrawingNode } from "@f1/sdk/vue";
import { effectScope, nextTick, ref } from "vue";

test("undo goes back a step at a time, and quick changes of the same thing are one step", () => {
  const undo = createUndo("a");
  undo.change("b");
  undo.change("bc", "name", 1000);
  undo.change("bcd", "name", 1500);
  undo.change("bcde", "name", 4000);
  const back = () => (undo.undo(), undo.current);
  expect([back(), back(), back(), back()]).toEqual(["bcd", "b", "a", "a"]);
  undo.redo();
  expect([undo.current, undo.canRedo]).toEqual(["b", true]);
  undo.change("x");
  expect([undo.canRedo, undo.canUndo]).toEqual([false, true]);
  undo.reset("new");
  expect([undo.current, undo.canUndo]).toEqual(["new", false]);
});

test("zooming keeps what the mouse points at, and has limits", () => {
  const camera = zoomed({ x: 0, y: 0, zoom: 1 }, 2, { x: 100, y: 50 });
  expect(toDrawing(camera, { x: 100, y: 50 })).toEqual({ x: 100, y: 50 });
  expect(zoomed(camera, 50, { x: 0, y: 0 }).zoom).toBe(2);
  expect(zoomed(camera, 0, { x: 0, y: 0 }).zoom).toBe(0.2);
});

test("showing all puts everything in the middle, and never larger than it is", () => {
  const box = { x: 100, y: 100, width: 200, height: 100 };
  expect(showingAll([box], { width: 1000, height: 500 })).toEqual({ zoom: 1, x: 300, y: 100 });
  const camera = showingAll([box, { ...box, x: 2000 }], { width: 1000, height: 500 });
  expect(camera.zoom).toBeCloseTo(920 / 2100);
  expect(showingAll([], { width: 10, height: 10 })).toEqual({ x: 0, y: 0, zoom: 1 });
});

test("a new node does not cover another one", () => {
  const box = { x: 0, y: 0, width: 200, height: 100 };
  const place = freePlace({ x: 10, y: 10 }, box, [box]);
  expect(overlaps({ ...box, ...place }, box)).toBe(false);
  expect(boxBetween({ x: 10, y: 0 }, { x: 0, y: 5 })).toEqual({ x: 0, y: 0, width: 10, height: 5 });
});

test("the same middle of the drawing is seen at the same zoom in a window of another size", () => {
  const seen = seenIn({ x: 100, y: 50, zoom: 0.5 }, { width: 1000, height: 600 });
  expect(seen).toEqual({ x: 800, y: 500, zoom: 0.5 });
  const camera = cameraAt(seen, { width: 400, height: 800 });
  expect(seenIn(camera, { width: 400, height: 800 })).toEqual(seen);
  // A zoom that cannot be chosen in the editor either.
  expect(cameraAt({ x: 0, y: 0, zoom: 90 }, { width: 400, height: 800 }).zoom).toBe(2);
});

const ports = (x: number, y: number) => [{ id: "in", side: "input", x, y: y + 20 }, { id: "out", side: "output", x: x + 100, y: y + 20 }] as const;
const node = (id: string, x: number): DrawingNode => ({ id, title: id, x, y: 0, width: 100, height: 40, ports: ports(x, 0) });

/** A view of two nodes, where only an output and an input can be linked. */
function makeView() {
  const links: [DrawingEnd, DrawingEnd][] = [];
  const isReady = ref(true);
  const view = effectScope(true).run(() =>
    useDrawingView({ nodes: () => [node("a", 0), node("b", 1000)], isReady: () => isReady.value, whyNot: (first, second) => (first.port === second.port ? "Both are the same" : undefined), link: (...ends) => links.push(ends) }),
  )!;
  return { view, links, isReady };
}

test("all of a drawing is seen first, once it is known what there is and how large the window is", async () => {
  const { view, isReady } = makeView();
  isReady.value = false;
  view.setWindowSize({ width: 500, height: 300 });
  await nextTick();
  expect(view.isShown.value).toBe(false);
  isReady.value = true;
  await nextTick();
  expect([view.isShown.value, view.seen.value]).toEqual([true, undefined]);
  expect(view.middle().x).toBeCloseTo(550);
  expect(view.middle().y).toBeCloseTo(20);
  // It is still all of it when the window gets another size, and no longer when the user has zoomed.
  view.setWindowSize({ width: 700, height: 300 });
  expect(view.seen.value).toBeUndefined();
  view.zoomTo(1);
  expect(view.seen.value?.zoom).toBe(1);
});

test("the place that an address says is seen instead, also when it is said before anything is known", async () => {
  const { view } = makeView();
  view.see({ x: 40, y: 50, zoom: 0.5 });
  view.setWindowSize({ width: 500, height: 300 });
  await nextTick();
  expect(view.seen.value).toEqual({ x: 40, y: 50, zoom: 0.5 });
  view.show(new Set(["b"]));
  expect(view.middle()).toEqual({ x: 1050, y: 20 });
});

test("a line is drawn by choosing one port and then another, and one that does not match can be followed by another choice", () => {
  const { view, links } = makeView();
  const [out, other, into] = [{ node: "a", port: "out" }, { node: "b", port: "out" }, { node: "b", port: "in" }];
  expect(view.choosePort(out)).toBe(true);
  expect(view.linking.value).toEqual({ end: out, side: "output", pointer: { x: 100, y: 20 } });
  expect(view.reasons.value!.get("b:out")).toBe("Both are the same");
  expect(view.reasons.value!.get("b:in")).toBeUndefined();
  view.choosePort(other);
  expect([view.linking.value?.end, links]).toEqual([out, []]);
  view.choosePort(into);
  expect([view.linking.value, view.reasons.value, links]).toEqual([undefined, undefined, [[out, into]]]);
  view.choosePort(out);
  view.choosePort(out);
  expect([view.linking.value, links.length]).toEqual([undefined, 1]);
});

test("letting go links to the port that was near, or to nothing", () => {
  const { view, links } = makeView();
  const [out, into] = [{ node: "a", port: "out" }, { node: "b", port: "in" }];
  view.choosePort(out);
  view.finishLinking();
  expect(links).toEqual([]);
  view.choosePort(out);
  view.linking.value = { ...view.linking.value!, target: into };
  view.finishLinking();
  expect(view.linking.value).toBeUndefined();
  expect(links).toEqual([[out, into]]);
});
