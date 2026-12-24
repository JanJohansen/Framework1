import { isAsked, objectIdIn, partIn } from "./address-texts.ts";
import { insideOf, type InsideOfProgram, type ObjectFacts } from "./inside.ts";
import { nameOf, type Program } from "./programs.ts";

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Who uses whose objects, for Architecture. `architectureOf` works out the programs and the lines between them from what each
 * program subscribes to and has asked for. `layoutArchitecture` gives every program and every line its place. The owners stand in
 * the left column, the programs that own and use in the middle, and the users on the right. A line runs in the gutters between the
 * columns, and one that must cross the middle goes along a lane above all programs, so that no line runs behind a program.
 * Plain functions, so that the rules are tested without the page.
 */

/** The ID that F1 uses as the owner of its own objects, such as types and queries. */
export const frameworkOwnerId = "f1";

/** Values go from the owner to the user, in blue. Asks go from the user to the owner, in green. */
export type LineType = "values" | "asks";

/** The column of a program: it only owns, it owns and uses, or it only uses. */
export type Column = "owners" | "both" | "users";

/** One program in Architecture, which is a card of Programs or F1 itself. */
export interface ArchitectureNode {
  /** The ID of the client object, such as `client/kitchen`, or `f1` for F1 itself. */
  readonly id: string;
  readonly name: string;
  readonly isMissing: boolean;
  readonly ownedCount: number;
  readonly column: Column;
  /** How many objects of the program are in use now by others. It is shown when the program is closed. */
  readonly usedCount: number;
  /** What is inside the program, objects of its owner that are in use. Only there when the program is open. */
  readonly inside?: InsideOfProgram;
}

/** One part of an object that a user has, such as `output on` of `hue/lamp`, or `everything` for the whole object. */
export interface LinePart {
  readonly objectId: string;
  readonly port: string;
  /** For an ask, when the user last asked for it, in milliseconds since 1970 in UTC. Values have none. */
  readonly lastUsedAt?: number;
}

/** A line from one owner to one user, with the objects behind it. Its ID is the type, the owner and the user. */
export interface ArchitectureLine {
  /** Such as `values:client/hue>client/kitchen`. It is also the part of the web address that the selection uses. */
  readonly id: string;
  readonly type: LineType;
  readonly ownerId: string;
  readonly userId: string;
  /** The objects behind the line, each once, sorted. */
  readonly objectIds: readonly string[];
  /** The ports of the objects, sorted by object and then port. */
  readonly parts: readonly LinePart[];
  /** For an ask, the latest time of any of its parts. A line that has just been asked for is lit. */
  readonly lastAskedAt?: number;
}

/** How long after an ask its green line stays lit, in milliseconds. */
export const litWindowMs = 3000;

/**
 * Which green lines are lit, which shows that something has just been asked for. A line is lit from when the page sees that it has been used again, since the
 * clock of F1, which says when that was, can be another one than that of the browser. Give `update` the lines each time they change.
 */
export interface LitLines {
  update(lines: readonly ArchitectureLine[], now: number): void;
  isLit(lineId: string, now: number): boolean;
}

export function createLitLines(): LitLines {
  const lastAsked = new Map<string, number>();
  const litFrom = new Map<string, number>();
  return {
    update(lines, now) {
      for (const { id, lastAskedAt } of lines) {
        if (lastAskedAt === undefined) continue;
        const before = lastAsked.get(id);
        lastAsked.set(id, lastAskedAt);
        // Nothing but the clocks can tell whether a line that is seen for the first time has just been used.
        const isJustUsed = before === undefined ? Math.abs(now - lastAskedAt) < litWindowMs : lastAskedAt > before;
        if (isJustUsed) litFrom.set(id, now);
      }
    },
    isLit: (id, now) => now - (litFrom.get(id) ?? -Infinity) < litWindowMs,
  };
}

/** What is known of a program before its column is worked out, and the name of the owner its objects belong to. */
interface NodeFacts {
  readonly id: string;
  readonly name: string;
  readonly isMissing: boolean;
  readonly ownedCount: number;
  readonly ownerName: string;
}

export interface ArchitectureResult {
  /** The programs that have at least one line, with their columns, sorted by name. */
  readonly nodes: readonly ArchitectureNode[];
  readonly lines: readonly ArchitectureLine[];
  /** The programs without any line. They are listed apart, not drawn. */
  readonly apart: readonly ArchitectureNode[];
}

/** The ID of the program that owns the objects of a name: `client/<name>`, or F1 itself. */
export function nodeIdOfOwner(ownerName: string): string {
  return ownerName === frameworkOwnerId ? frameworkOwnerId : `client/${ownerName}`;
}

/**
 * The programs and lines of Architecture. A program does not draw a line to its own objects. Objects of F1 count only when `showsF1` is
 * set, and then F1 is a program with `f1OwnedCount` objects. A line is kept only if both of its ends are shown.
 */
export function architectureOf(
  programs: readonly Program[],
  ownerOf: (objectId: string) => string,
  showsF1: boolean,
  f1OwnedCount: number,
  /** The objects that the programs own, for what is inside each open program. */
  objects: readonly ObjectFacts[] = [],
  /** The programs that are open, by node ID. */
  openIds: ReadonlySet<string> = new Set(),
): ArchitectureResult {
  const shownIds = new Set(programs.map(({ id }) => id));
  if (showsF1) shownIds.add(frameworkOwnerId);
  const groups = new Map<string, { type: LineType; ownerId: string; userId: string; parts: Map<string, LinePart> }>();
  /** Adds one part to its line. A part asked for again keeps its latest time. */
  const add = (type: LineType, ownerId: string, userId: string, address: string, ts?: number) => {
    const key = `${type}:${ownerId}>${userId}`;
    const group = groups.get(key) ?? { type, ownerId, userId, parts: new Map<string, LinePart>() };
    const objectId = objectIdIn(address);
    const port = partIn(address);
    const partKey = `${objectId} ${port}`;
    const earlier = group.parts.get(partKey)?.lastUsedAt;
    const latest = ts === undefined ? earlier : Math.max(ts, earlier ?? ts);
    group.parts.set(partKey, latest === undefined ? { objectId, port } : { objectId, port, lastUsedAt: latest });
    groups.set(key, group);
  };

  for (const program of programs) {
    const ownName = nameOf(program.id);
    for (const address of program.subscriptions) {
      const ownerId = nodeIdOfOwner(ownerOf(objectIdIn(address)));
      if (ownerId === nodeIdOfOwner(ownName) || !shownIds.has(ownerId)) continue;
      add("values", ownerId, program.id, address);
    }
    for (const { address, ts } of program.requests) {
      if (!isAsked(address)) continue;
      const ownerId = nodeIdOfOwner(ownerOf(objectIdIn(address)));
      if (ownerId === nodeIdOfOwner(ownName) || !shownIds.has(ownerId)) continue;
      add("asks", ownerId, program.id, address, ts);
    }
  }

  const lines: ArchitectureLine[] = [...groups.values()]
    .map(({ type, ownerId, userId, parts }) => {
      const sortedParts = [...parts.values()].sort((first, second) => compare(first.objectId, second.objectId) || compare(first.port, second.port));
      const times = sortedParts.map(({ lastUsedAt }) => lastUsedAt).filter((time): time is number => time !== undefined);
      return {
        id: `${type}:${ownerId}>${userId}`,
        type,
        ownerId,
        userId,
        objectIds: [...new Set(sortedParts.map(({ objectId }) => objectId))],
        parts: sortedParts,
        ...(times.length > 0 ? { lastAskedAt: Math.max(...times) } : {}),
      };
    })
    .sort((first, second) => (first.id < second.id ? -1 : first.id > second.id ? 1 : 0));

  const owners = new Set(lines.map(({ ownerId }) => ownerId));
  const users = new Set(lines.map(({ userId }) => userId));
  const connected = new Set([...owners, ...users]);
  // The objects that each owner has in use now, from its values lines. What is inside a program is worked out from these.
  const usedByOwner = new Map<string, Set<string>>();
  for (const line of lines) {
    if (line.type !== "values") continue;
    const used = usedByOwner.get(line.ownerId) ?? new Set<string>();
    for (const objectId of line.objectIds) used.add(objectId);
    usedByOwner.set(line.ownerId, used);
  }
  const nodeOf = (facts: NodeFacts): ArchitectureNode => {
    const column: Column = owners.has(facts.id) && users.has(facts.id) ? "both" : owners.has(facts.id) ? "owners" : "users";
    const used = usedByOwner.get(facts.id) ?? new Set<string>();
    const inside = openIds.has(facts.id) ? insideOf(facts.ownerName, objects, used) : undefined;
    return {
      id: facts.id,
      name: facts.name,
      isMissing: facts.isMissing,
      ownedCount: facts.ownedCount,
      column,
      usedCount: used.size,
      ...(inside === undefined ? {} : { inside }),
    };
  };
  const facts: NodeFacts[] = [
    ...programs.map((program) => ({
      id: program.id,
      name: program.name,
      isMissing: program.isMissing,
      ownedCount: program.ownedCount,
      ownerName: nameOf(program.id),
    })),
    ...(showsF1 ? [{ id: frameworkOwnerId, name: "F1 itself", isMissing: false, ownedCount: f1OwnedCount, ownerName: frameworkOwnerId }] : []),
  ];
  const all = facts.map(nodeOf).sort((first, second) => compare(first.name, second.name));
  return {
    nodes: all.filter(({ id }) => connected.has(id)),
    lines,
    apart: all.filter(({ id }) => !connected.has(id)),
  };
}

/** The thickness of a line in pixels: thicker with more objects, but never thicker than 10. */
export function lineWidthOf(line: ArchitectureLine): number {
  return Math.min(10, 1.5 + Math.sqrt(line.objectIds.length));
}

/** A point of a route, in the pixels of the drawing. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where a program stands in the drawing: its top left corner and its size. */
export interface ArchitectureBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly node: ArchitectureNode;
}

export interface ArchitectureLayout {
  readonly width: number;
  readonly height: number;
  /** The boxes by node ID. */
  readonly boxes: ReadonlyMap<string, ArchitectureBox>;
  /** The route of each line by line ID, from the owner to the user. Every segment is horizontal or vertical. */
  readonly routes: ReadonlyMap<string, readonly Point[]>;
}

/** Sizes in pixels. A gutter is wide enough for one vertical segment per line, and the lane above the programs has one row per line. */
const boxWidth = 220;
export const boxHeight = 52;
const rowGap = 14;
/** The height of one object inside an open program, in pixels. */
export const itemHeight = 18;

/** The height of a program's box: its title, and a row for each object inside it and one for the others, when it is open. */
export function boxHeightOf(node: ArchitectureNode): number {
  const rows = node.inside === undefined ? 0 : node.inside.items.length + (node.inside.otherCount > 0 ? 1 : 0);
  return boxHeight + rows * itemHeight;
}
const edge = 16;
const laneGap = 6;
const gutterBase = 24;
/** The column index of each column, which is also the order from the left. */
const columnIndex: Record<Column, number> = { owners: 0, both: 1, users: 2 };

/**
 * Places the programs in three columns and routes every line. The owner side of a line leaves its program to the right, and the user
 * side enters from the left. A line between neighbouring columns uses one gutter. A line that must pass the middle goes up to a lane
 * above all programs, and then down. Lanes in the same gutter get their own x, and lanes above get their own y, so lines do not
 * overlap each other.
 */
export function layoutArchitecture(nodes: readonly ArchitectureNode[], lines: readonly ArchitectureLine[]): ArchitectureLayout {
  const columns: ArchitectureNode[][] = [[], [], []];
  for (const node of nodes) columns[columnIndex[node.column]]!.push(node);

  // Gutter 1 is between the first and the second column, gutter 2 between the second and the third.
  const gutterOwnerSide = (column: number) => (column === 0 ? 1 : 2);
  const gutterUserSide = (column: number) => (column === 1 ? 1 : 2);
  const columnOfNode = new Map(nodes.map((node) => [node.id, columnIndex[node.column]]));
  const gutterSides = lines.map((line) => ({
    owner: gutterOwnerSide(columnOfNode.get(line.ownerId)!),
    user: gutterUserSide(columnOfNode.get(line.userId)!),
  }));
  const gutterCount = [0, 0, 0];
  for (const { owner, user } of gutterSides) {
    gutterCount[owner]!++;
    if (user !== owner) gutterCount[user]!++;
  }
  const gutterWidth = (gutter: number) => gutterBase + gutterCount[gutter]! * laneGap;
  const columnX = [edge, 0, 0];
  columnX[1] = columnX[0]! + boxWidth + gutterWidth(1);
  columnX[2] = columnX[1]! + boxWidth + gutterWidth(2);
  const gutterStart = [0, columnX[0]! + boxWidth, columnX[1]! + boxWidth];
  const gutterUsed = [0, 0, 0];
  /** The next free x in a gutter, so that each line of the gutter has its own vertical segment. */
  const laneX = (gutter: number) => {
    const x = gutterStart[gutter]! + gutterBase / 2 + laneGap * gutterUsed[gutter]!;
    gutterUsed[gutter]!++;
    return x;
  };

  // Lines that pass the middle column go along a lane above all programs, one row each.
  const bandLines = gutterSides.filter(({ owner, user }) => owner !== user).length;
  const boxesTop = edge + bandLines * laneGap + edge;
  let bandRow = 0;

  const boxes = new Map<string, ArchitectureBox>();
  // Each column stacks its boxes from the top, each as tall as its rows need, so that an open program pushes the ones below it down.
  let tallest = 0;
  columns.forEach((column, index) => {
    let y = boxesTop;
    for (const node of column) {
      const height = boxHeightOf(node);
      boxes.set(node.id, { x: columnX[index]!, y, width: boxWidth, height, node });
      y += height + rowGap;
    }
    tallest = Math.max(tallest, y - rowGap - boxesTop);
  });

  const routes = new Map<string, Point[]>();
  lines.forEach((line, index) => {
    const owner = boxes.get(line.ownerId)!;
    const user = boxes.get(line.userId)!;
    const { owner: ownerGutter, user: userGutter } = gutterSides[index]!;
    const ownerY = owner.y + boxHeight / 2;
    const userY = user.y + boxHeight / 2;
    const ownerRight = owner.x + boxWidth;
    const userLeft = user.x;
    const ownerX = laneX(ownerGutter);
    if (ownerGutter === userGutter) {
      routes.set(line.id, [
        { x: ownerRight, y: ownerY },
        { x: ownerX, y: ownerY },
        { x: ownerX, y: userY },
        { x: userLeft, y: userY },
      ]);
      return;
    }
    const laneY = edge + bandRow * laneGap;
    bandRow++;
    const userX = laneX(userGutter);
    routes.set(line.id, [
      { x: ownerRight, y: ownerY },
      { x: ownerX, y: ownerY },
      { x: ownerX, y: laneY },
      { x: userX, y: laneY },
      { x: userX, y: userY },
      { x: userLeft, y: userY },
    ]);
  });

  return {
    width: columnX[2]! + boxWidth + edge,
    height: boxesTop + tallest + edge,
    boxes,
    routes,
  };
}

/** The lines that carry an object, whether values or requests for it, in the order of the lines. */
export function linesOfObject(lines: readonly ArchitectureLine[], objectId: string): ArchitectureLine[] {
  return lines.filter((line) => line.objectIds.includes(objectId));
}

/**
 * The programs that use an object: they subscribe to something of it, or have set an input or run a call. It is known also when the owner is not in the
 * drawing. The owner itself does not count.
 */
export function usersOfObject(programs: readonly Program[], objectId: string): Program[] {
  const isAbout = (address: string) => objectIdIn(address) === objectId;
  const isOwner = ({ id }: Program) => objectId.startsWith(`${nameOf(id)}/`);
  return programs.filter((program) => !isOwner(program) && (program.subscriptions.some(isAbout) || program.requests.some(({ address }) => isAsked(address) && isAbout(address))));
}

/** The ports of one object that a line carries, in words and sorted, such as `output on`. */
export function portsOfObject(line: ArchitectureLine, objectId: string): string[] {
  return line.parts.filter((part) => part.objectId === objectId).map(({ port }) => port);
}
