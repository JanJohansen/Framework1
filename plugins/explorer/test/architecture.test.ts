import { expect, test } from "bun:test";
import { architectureOf, createLitLines, layoutArchitecture, lineWidthOf, linesOfObject, litWindowMs, usersOfObject, portsOfObject, type ArchitectureBox, type ArchitectureLine } from "../src/ui/architecture.ts";
import type { Program } from "../src/ui/programs.ts";
import type { ObjectFacts } from "../src/ui/inside.ts";

/** A program for the tests, with the facts that Architecture reads. Objects of `type/...` belong to F1, the rest to their prefix. */
function program(id: string, facts: Partial<Program> = {}): Program {
  return {
    id,
    name: id.replace("client/", ""),
    type: "device",
    isConnected: true,
    isDisabled: false,
    isMissing: false,
    errors: [],
    ownedCount: 0,
    subscriptions: [],
    requests: [],
    ...facts,
  };
}
const ownerOf = (objectId: string) => (objectId.startsWith("type/") ? "f1" : objectId.split("/")[0]!);

/** A small home: hue owns a lamp, hall owns a switch and uses the lamp, kitchen uses the switch. */
function smallHome() {
  return [
    program("client/hue", { ownedCount: 1 }),
    program("client/hall", { ownedCount: 1, subscriptions: ["hue/lamp:outputs.on"], requests: [{ address: "hue/lamp:inputs.on", ts: 1 }] }),
    program("client/kitchen", { subscriptions: ["hall/switch:outputs.on", "hue/lamp"] }),
    program("client/idle"),
  ];
}

test("an owner is on the left, a program that owns and uses is in the middle, and one that only uses is on the right", () => {
  const { nodes } = architectureOf(smallHome(), ownerOf, false, 0);
  const columnOf = Object.fromEntries(nodes.map((node) => [node.id, node.column]));
  expect(columnOf).toEqual({ "client/hue": "owners", "client/hall": "both", "client/kitchen": "users" });
});

test("the lines are exactly those that follow from subscriptions and requests, with the objects and ports behind them", () => {
  const { lines } = architectureOf(smallHome(), ownerOf, false, 0);
  expect(lines.map(({ id, type, objectIds }) => ({ id, type, objectIds }))).toEqual([
    { id: "asks:client/hue>client/hall", type: "asks", objectIds: ["hue/lamp"] },
    { id: "values:client/hall>client/kitchen", type: "values", objectIds: ["hall/switch"] },
    { id: "values:client/hue>client/hall", type: "values", objectIds: ["hue/lamp"] },
    { id: "values:client/hue>client/kitchen", type: "values", objectIds: ["hue/lamp"] },
  ]);
  expect(lines.find(({ id }) => id === "values:client/hue>client/kitchen")?.parts).toEqual([{ objectId: "hue/lamp", port: "everything" }]);
  expect(lines.find(({ id }) => id === "asks:client/hue>client/hall")?.parts).toEqual([{ objectId: "hue/lamp", port: "input on", lastUsedAt: 1 }]);
});

test("a program does not draw a line to its own objects, and what F1 owns is drawn only when it is shown", () => {
  const programs = [program("client/hue", { ownedCount: 1, subscriptions: ["hue/lamp:outputs.on"] }), program("client/browser", { subscriptions: ["type/light"] })];
  expect(architectureOf(programs, ownerOf, false, 3).lines).toEqual([]);
  const shown = architectureOf(programs, ownerOf, true, 3);
  expect(shown.lines.map(({ id }) => id)).toEqual(["values:f1>client/browser"]);
  expect(shown.nodes.find(({ id }) => id === "f1")).toEqual(expect.objectContaining({ name: "F1 itself", ownedCount: 3, column: "owners" }));
});

test("programs without any line are listed apart", () => {
  const { nodes, apart } = architectureOf(smallHome(), ownerOf, false, 0);
  expect(apart.map(({ id }) => id)).toEqual(["client/idle"]);
  expect(nodes.some(({ id }) => id === "client/idle")).toBe(false);
});

test("a line becomes thicker with more objects, and is never thinner than a thin one", () => {
  const one = architectureOf([program("client/a", { ownedCount: 1 }), program("client/b", { subscriptions: ["a/x:outputs.on"] })], ownerOf, false, 0).lines[0]!;
  const nine = architectureOf([program("client/a", { ownedCount: 9 }), program("client/b", { subscriptions: Array.from({ length: 9 }, (_, index) => `a/x${index}`) })], ownerOf, false, 0).lines[0]!;
  expect(lineWidthOf(nine)).toBeGreaterThan(lineWidthOf(one));
  expect(lineWidthOf(one)).toBeGreaterThan(0);
  expect(lineWidthOf(nine)).toBeLessThanOrEqual(10);
});

test("the boxes are in three columns, and every route starts at the edge of its owner and ends at the edge of its user", () => {
  const { nodes, lines } = architectureOf(smallHome(), ownerOf, false, 0);
  const layout = layoutArchitecture(nodes, lines);
  const box = (id: string) => layout.boxes.get(id)!;
  expect(box("client/hue").x).toBeLessThan(box("client/hall").x);
  expect(box("client/hall").x).toBeLessThan(box("client/kitchen").x);
  for (const line of lines) {
    const route = layout.routes.get(line.id)!;
    const owner = box(line.ownerId);
    const user = box(line.userId);
    expect(route[0]).toEqual({ x: owner.x + owner.width, y: owner.y + owner.height / 2 });
    expect(route[route.length - 1]).toEqual({ x: user.x, y: user.y + user.height / 2 });
  }
});

/** A made-up home of many programs, with a fixed seed, so that the test is the same each run. */
function randomHome(seed: number, programCount: number): Program[] {
  let state = seed;
  const next = (count: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % count;
  };
  const names = Array.from({ length: programCount }, (_, index) => `p${index}`);
  return names.map((name) => {
    const subscriptions = Array.from({ length: next(4) }, () => `${names[next(programCount)]}/o${next(5)}:outputs.on`);
    const requests = Array.from({ length: next(2) }, () => ({ address: `${names[next(programCount)]}/o${next(5)}:inputs.on`, ts: 1 }));
    return program(`client/${name}`, { ownedCount: next(3), subscriptions, requests });
  });
}

/** Whether an axis-aligned segment goes through the inside of a box. Touching the edges is allowed, since routes start and end there. */
function segmentEntersBox(from: { x: number; y: number }, to: { x: number; y: number }, box: ArchitectureBox): boolean {
  const left = box.x + 0.5;
  const right = box.x + box.width - 0.5;
  const top = box.y + 0.5;
  const bottom = box.y + box.height - 0.5;
  const minX = Math.min(from.x, to.x);
  const maxX = Math.max(from.x, to.x);
  const minY = Math.min(from.y, to.y);
  const maxY = Math.max(from.y, to.y);
  return minX < right && maxX > left && minY < bottom && maxY > top;
}

test("no line runs behind a program, in many made-up homes", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { nodes, lines } = architectureOf(randomHome(seed, 25), ownerOf, false, 0);
    const layout = layoutArchitecture(nodes, lines);
    for (const line of lines) {
      const route = layout.routes.get(line.id)!;
      for (let index = 0; index + 1 < route.length; index++) {
        for (const box of layout.boxes.values()) {
          expect(segmentEntersBox(route[index]!, route[index + 1]!, box)).toBe(false);
        }
      }
    }
  }
});

test("a program that only asks for something is a user, and is not listed apart", () => {
  const programs = [program("client/hue", { ownedCount: 1 }), program("client/wall", { requests: [{ address: "hue/lamp:inputs.on", ts: 5 }] })];
  const { nodes, apart } = architectureOf(programs, ownerOf, false, 0);
  expect(nodes.find(({ id }) => id === "client/wall")?.column).toBe("users");
  expect(apart).toEqual([]);
});

test("an ask line keeps the latest time of its parts, and is lit only for a short time after it", () => {
  const programs = [
    program("client/hue", { ownedCount: 1 }),
    program("client/wall", {
      requests: [
        { address: "hue/lamp:inputs.on", ts: 1000 },
        { address: "hue/lamp:inputs.on", ts: 4000 },
        { address: "hue/lamp:calls.blink", ts: 2000 },
      ],
    }),
  ];
  const line = architectureOf(programs, ownerOf, false, 0).lines[0]!;
  expect(line.lastAskedAt).toBe(4000);
  expect(line.parts.find(({ port }) => port === "input on")?.lastUsedAt).toBe(4000);
  expect(line.parts.find(({ port }) => port === "call blink")?.lastUsedAt).toBe(2000);
});

/** A green line that was last used at this time. */
const askedAt = (lastAskedAt: number) => ({ id: "asks:client/hue>client/kitchen", lastAskedAt }) as ArchitectureLine;

test("a line is lit for a moment after each time that something is asked for", () => {
  const lit = createLitLines();
  lit.update([askedAt(4000)], 4500);
  const { id } = askedAt(0);
  expect([lit.isLit(id, 4500), lit.isLit(id, 4500 + litWindowMs - 1), lit.isLit(id, 4500 + litWindowMs)]).toEqual([true, true, false]);
  lit.update([askedAt(4000)], 9000);
  expect(lit.isLit(id, 9000)).toBe(false);
  lit.update([askedAt(9500)], 9600);
  expect(lit.isLit(id, 9600)).toBe(true);
});

test("a line is lit for the same time when the clock of the browser is wrong", () => {
  for (const wrongBy of [-60_000, 60_000]) {
    const lit = createLitLines();
    const { id } = askedAt(0);
    // It cannot be known whether it was just now when it is seen for the first time.
    lit.update([askedAt(100_000)], 100_000 + wrongBy);
    expect(lit.isLit(id, 100_000 + wrongBy)).toBe(false);
    lit.update([askedAt(110_000)], 110_000 + wrongBy);
    expect(lit.isLit(id, 110_000 + wrongBy)).toBe(true);
    expect(lit.isLit(id, 110_000 + wrongBy + litWindowMs)).toBe(false);
  }
});

test("who uses an object is known also when its owner is not shown", () => {
  const programs = [program("client/hue", { subscriptions: ["hue/lamp"] }), program("client/browser", { subscriptions: ["plugin/hue:outputs.ui"] }), program("client/hall", { requests: [{ address: "plugin/hue:calls.stop", ts: 1 }] })];
  expect(usersOfObject(programs, "plugin/hue").map(({ id }) => id)).toEqual(["client/browser", "client/hall"]);
  expect(usersOfObject(programs, "plugin/hue-2")).toEqual([]);
});

test("a value line is never lit", () => {
  const line = architectureOf([program("client/hue", { ownedCount: 1 }), program("client/kitchen", { subscriptions: ["hue/lamp"] })], ownerOf, false, 0).lines[0]!;
  const lit = createLitLines();
  lit.update([line], Date.now());
  expect(lit.isLit(line.id, Date.now())).toBe(false);
});

test("only an open program has what is inside it, and the objects in use are counted for each", () => {
  const programs = [program("client/hue", { ownedCount: 2 }), program("client/kitchen", { subscriptions: ["hue/bridge:outputs.on", "hue/lamp:outputs.on"] })];
  const objects: ObjectFacts[] = [
    { id: "hue/bridge", ownerId: "hue", tags: {} },
    { id: "hue/lamp", ownerId: "hue", tags: { "part-of": ["hue/bridge"] } },
  ];
  const closed = architectureOf(programs, ownerOf, false, 0, objects, new Set());
  expect(closed.nodes.find(({ id }) => id === "client/hue")).toEqual(expect.objectContaining({ usedCount: 2 }));
  expect(closed.nodes.find(({ id }) => id === "client/hue")?.inside).toBeUndefined();
  const opened = architectureOf(programs, ownerOf, false, 0, objects, new Set(["client/hue"]));
  expect(opened.nodes.find(({ id }) => id === "client/hue")?.inside).toEqual({
    items: [
      { objectId: "hue/bridge", depth: 0 },
      { objectId: "hue/lamp", depth: 1 },
    ],
    otherCount: 0,
  });
});

test("an open program is taller, and the drawing still holds it", () => {
  const programs = [program("client/hue", { ownedCount: 1 }), program("client/kitchen", { subscriptions: ["hue/lamp:outputs.on"] }), program("client/hall", { subscriptions: ["hue/lamp:outputs.on"] })];
  const objects: ObjectFacts[] = [{ id: "hue/lamp", ownerId: "hue", tags: {} }];
  const closed = architectureOf(programs, ownerOf, false, 0, objects, new Set());
  const opened = architectureOf(programs, ownerOf, false, 0, objects, new Set(["client/hue"]));
  const closedLayout = layoutArchitecture(closed.nodes, closed.lines);
  const openedLayout = layoutArchitecture(opened.nodes, opened.lines);
  expect(openedLayout.boxes.get("client/hue")!.height).toBeGreaterThan(closedLayout.boxes.get("client/hue")!.height);
  const hue = openedLayout.boxes.get("client/hue")!;
  expect(openedLayout.height).toBeGreaterThanOrEqual(hue.y + hue.height);
});

test("no line runs behind a program when all programs are open, in many made-up homes", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const programs = randomHome(seed, 20);
    const ownedIds = new Set(programs.flatMap(({ subscriptions }) => subscriptions.map((address) => address.split(":")[0]!)));
    const objects: ObjectFacts[] = [...ownedIds].map((id, index) => ({ id, ownerId: id.split("/")[0]!, tags: { holds: [[...ownedIds][(index + 1) % ownedIds.size]!] } }));
    const openIds = new Set(programs.map(({ id }) => id));
    const { nodes, lines } = architectureOf(programs, ownerOf, false, 0, objects, openIds);
    const layout = layoutArchitecture(nodes, lines);
    for (const line of lines) {
      const route = layout.routes.get(line.id)!;
      for (let index = 0; index + 1 < route.length; index++) {
        for (const box of layout.boxes.values()) expect(segmentEntersBox(route[index]!, route[index + 1]!, box)).toBe(false);
      }
    }
  }
});

test("the lines of one object are those that carry it, and its ports on a line are the ones that are used", () => {
  const programs = [
    program("client/hue", { ownedCount: 1 }),
    program("client/kitchen", { subscriptions: ["hue/lamp:outputs.on", "hue/lamp:outputs.brightness"] }),
    program("client/wall", { requests: [{ address: "hue/lamp:inputs.on", ts: 3 }] }),
    program("client/hall", { subscriptions: ["hue/other"] }),
  ];
  const { lines } = architectureOf(programs, ownerOf, false, 0);
  const forLamp = linesOfObject(lines, "hue/lamp");
  expect(forLamp.map(({ id }) => id)).toEqual(["asks:client/hue>client/wall", "values:client/hue>client/kitchen"]);
  expect(portsOfObject(forLamp[1]!, "hue/lamp")).toEqual(["output brightness", "output on"]);
});
