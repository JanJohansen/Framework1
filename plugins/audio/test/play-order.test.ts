import { expect, test } from "bun:test";
import { createPlayOrder } from "../src/plugin-server/play-order.ts";

const files = ["a", "b", "c", "d"];
/** Random, but the same in each run. */
function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

test("without shuffle, the files come in their order, and begin again after the last", () => {
  const order = createPlayOrder();
  expect(order.first(files, false)).toBe("a");
  expect(order.next(files, "a", false)).toEqual({ source: "b", isNewRound: false });
  expect(order.next(files, "d", false)).toEqual({ source: "a", isNewRound: true });
  expect(order.previous(files, "b", false)).toBe("a");
  expect(order.previous(files, "a", false)).toBe("d");
  // One that is not in the folder, such as a URL.
  expect(order.next(files, "elsewhere", false)).toEqual({ source: "a", isNewRound: false });
  expect(order.previous(files, "elsewhere", false)).toBe("d");
  expect(order.first([], false)).toBeUndefined();
  expect(order.next([], "a", false)).toBeUndefined();
  expect(order.previous([], "a", false)).toBeUndefined();
});

test("with shuffle, each file is played once before any is played again, and never twice in a row", () => {
  for (let seed = 1; seed < 50; seed++) {
    const order = createPlayOrder(seeded(seed));
    let current = "c";
    const played = [current];
    for (let step = 1; step < 12; step++) {
      const next = order.next(files, current, true)!;
      expect(next.isNewRound).toBe(step % 4 === 0);
      expect(next.source).not.toBe(current);
      played.push((current = next.source));
    }
    for (const start of [0, 4, 8]) expect(played.slice(start, start + 4).sort()).toEqual(files);
  }
});

test("with shuffle, previous goes back to what was played, and stays at the first one", () => {
  const order = createPlayOrder(seeded());
  const first = order.first(files, true)!;
  const second = order.next(files, first, true)!.source;
  expect(order.previous(files, second, true)).toBe(first);
  expect(order.previous(files, first, true)).toBe(first);
  expect(order.next(files, first, true)!.source).toBe(second);
});

test("with shuffle, a new file is played in the same round, and one that is gone is not", () => {
  const order = createPlayOrder(seeded());
  let current = order.first(files, true)!;
  const now = [...files.filter((file) => file !== files.find((each) => each !== current)), "new"];
  const played = [current];
  for (let step = 1; step < now.length; step++) played.push((current = order.next(now, current, true)!.source));
  expect(played.sort()).toEqual([...now].sort());
  expect(order.next(now, current, true)!.isNewRound).toBe(true);
});
