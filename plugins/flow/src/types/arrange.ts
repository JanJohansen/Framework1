/** Gives nodes a place that nobody has placed, so that a flow can be described without thinking of where things are. */
import type { DrawnLink } from "./flow-graph.ts";

interface Size {
  readonly width: number;
  readonly height: number;
}
interface Place {
  readonly x: number;
  readonly y: number;
}
/** In pixels. Between a node and the next one, across and down. They fit the grid of the editor, which is 20. */
const across = 100;
const down = 40;

/**
 * Where each node of `unplaced` comes, by its ID: to the right of those that it gets something from, or to the left of those that it gives something to, and below
 * what is there already. The nodes in `placed` stay where they are.
 */
export function placesFor(unplaced: ReadonlyMap<string, Size>, placed: ReadonlyMap<string, Size & Place>, links: readonly Pick<DrawnLink, "from" | "to">[]): Map<string, Place> {
  const boxes = new Map(placed);
  const places = new Map<string, Place>();
  const waiting = new Set(unplaced.keys());
  const before = (id: string) => links.filter(({ to, from }) => to.node === id && from.node !== id).map(({ from }) => from.node);
  const after = (id: string) => links.filter(({ from, to }) => from.node === id && to.node !== id).map(({ to }) => to.node);

  function put(id: string, wanted: Place) {
    const size = unplaced.get(id)!;
    let { y } = wanted;
    const covers = (box: Size & Place) => wanted.x < box.x + box.width + across / 2 && box.x < wanted.x + size.width + across / 2 && y < box.y + box.height + down && box.y < y + size.height + down;
    for (let blocking; (blocking = [...boxes.values()].find(covers)); ) y = blocking.y + blocking.height + down;
    boxes.set(id, { ...size, x: wanted.x, y });
    places.set(id, { x: wanted.x, y });
    waiting.delete(id);
  }

  while (waiting.size > 0) {
    // In a loop, no node comes first, and any of them is then taken.
    const id = [...waiting].find((each) => before(each).every((source) => !waiting.has(source))) ?? [...waiting][0]!;
    const sources = before(id).flatMap((source) => boxes.get(source) ?? []);
    const targets = after(id).flatMap((target) => boxes.get(target) ?? []);
    if (sources.length > 0) put(id, { x: Math.max(...sources.map(({ x, width }) => x + width)) + across, y: Math.min(...sources.map(({ y }) => y)) });
    else if (targets.length > 0) put(id, { x: Math.min(...targets.map(({ x }) => x)) - across - unplaced.get(id)!.width, y: Math.min(...targets.map(({ y }) => y)) });
    else put(id, { x: 0, y: 0 });
  }
  return places;
}
