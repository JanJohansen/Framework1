import { mcpTools, defineType, F1Error, type McpAnswer, type McpTool, type Client } from "@f1/sdk";
import { aspectRatioOf, isScreen } from "../types/aspect-ratio.ts";
import { overlaps } from "../types/grid.ts";
import { longestName, readLayout, type Card, type Layout } from "../types/layout.ts";
import { boardOfTarget, targetOfBoard } from "../types/page-link.ts";
import { portsOf } from "../types/ports.ts";
import { dashboardGuide, rowsOnScreen } from "./agent-guide.ts";
import type { Boards } from "./boards.ts";

const tools: McpTool[] = [
  { call: "guide", name: "read_dashboard_guide", level: "look" },
  { call: "read", name: "read_dashboard", level: "look" },
  { call: "save", name: "save_dashboard", level: "make" },
];

const mcpToolsType = defineType({
  name: "dashboard.mcp-tools@1",
  isSystem: true,
  description: "Lets AI agents read and make dashboards",
  calls: {
    guide: { name: "Read the guide to dashboards", description: "How a dashboard is described: the screens, the grid, good sizes, and every type of card with examples. Read it before you use save_dashboard", result: "json@1" },
    read: {
      name: "Read a dashboard",
      description: "What is on a dashboard, with one card on each line, and its version. The dashboards are found with find_objects and the type dashboard.board",
      arguments: { id: { valueType: "string@1", description: "Such as dashboard/board-3" } },
      result: "json@1",
    },
    save: {
      name: "Save a dashboard",
      description: "Makes a new dashboard, or changes one when it gets an id. It is seen at once on every screen. Says all that is wrong when it is not saved. Read read_dashboard_guide first",
      arguments: {
        id: { valueType: "string@1", description: "The dashboard to change. Leave it out to make a new one", optional: true },
        basedOn: { valueType: "number@1", description: "The version that you have read, when you change one. It is not saved if somebody has changed it since", optional: true },
        name: { valueType: { type: "string@1", maxLength: longestName }, description: "What a new dashboard is called. One that exists keeps its name", optional: true },
        screen: { valueType: { type: "enum@1", choices: [{ value: "phone" }, { value: "tablet" }, { value: "computer" }] }, description: "What a new dashboard is made for", optional: true },
        format: { valueType: "string@1", description: "The aspect ratio, such as 16:10. The usual one of the screen when it is left out", optional: true },
        cards: { valueType: { type: "list@1", items: "json@1" }, description: "All the cards that it is to have. Those that are not in the list are removed" },
      },
      result: "json@1",
      accessLevel: "change",
    },
  },
});

/** Announces the object whose calls are the tools of AI agents for dashboards. */
export function startMcpTools(f1: Client, boards: Boards): void {
  /** What was wrong, in words that let an agent correct everything at once. */
  async function problemsOf({ cards, ...made }: Layout): Promise<string[]> {
    const alone = cards.map((card) => problemOf(() => readLayout({ ...made, cards: [card] })));
    const inSight = cards.filter((_, index) => alone[index] === undefined);
    const overlapping = inSight.flatMap((card, index) => inSight.slice(0, index).filter((other) => overlaps(other, card)).map((other) => `The cards "${other.key}" and "${card.key}" overlap`));
    const unknown = await Promise.all(inSight.map((card) => problemsWithObject(f1, card)));
    const problems = [...alone.filter((problem) => problem !== undefined), ...overlapping, ...unknown.flat()];
    // What the cards have to do with each other, such as that two have the same key.
    return problems.length > 0 ? problems : [problemOf(() => readLayout({ ...made, cards }))].filter((problem) => problem !== undefined);
  }

  f1.announce("mcp-tools", {
    type: [mcpTools, mcpToolsType],
    name: "Dashboards for AI agents",
    outputs: { tools: { value: tools } },
    onCall: {
      guide: (): McpAnswer => ({ text: dashboardGuide }),

      read({ id }): McpAnswer {
        const { name, layout, version } = boards.read(id);
        const aspectRatio = aspectRatioOf(layout);
        const title = `${name} (${id}), version ${version}, made for a ${layout.screen} in ${aspectRatio.name}: ${aspectRatio.columns} columns, and ${rowsOnScreen(aspectRatio)} rows on the first screen`;
        return { text: [title, ...(layout.cards.length === 0 ? ["There are no cards on it"] : layout.cards.map((card) => JSON.stringify(card)))].join("\n") };
      },

      async save({ id, basedOn, name, screen, format, cards }): Promise<McpAnswer> {
        const before = id === undefined ? undefined : boards.read(id);
        if (before && basedOn === undefined) throw new F1Error("invalid", "Say in basedOn which version you have read with read_dashboard");
        if (!before && !name?.trim()) throw new F1Error("invalid", "A new dashboard needs a name. To change one that exists, say its id");
        const wanted = screen ?? before?.layout.screen;
        if (!isScreen(wanted)) throw new F1Error("invalid", "A new dashboard needs a screen: phone, tablet or computer");
        // Another screen has aspect ratios of its own.
        const layout = withColumns({ screen: wanted, format: format ?? (before && wanted === before.layout.screen ? before.layout.format : aspectRatioOf({ screen: wanted }).name), cards: withKeys(cards) });
        const problems = await problemsOf(layout);
        if (problems.length > 0) throw new F1Error("invalid", `Nothing was saved. ${problems.length === 1 ? "This is wrong" : `These ${problems.length} things are wrong`}:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);

        const read = readLayout(layout);
        const saved = id ?? boards.createForAgent(name!, read);
        if (id !== undefined) boards.saveForAgent(id, read, basedOn);
        const { name: called, version } = boards.read(saved);
        const leftOut = layout.cards.flatMap((card, index) => Object.keys(card).filter((part) => !(part in read.cards[index]!)).map((part) => `${part} of "${card.key}"`));
        const text = [`The dashboard ${called} is saved as ${saved}, version ${version}`, ...(leftOut.length > 0 ? [`Left out, since such a card does not have it: ${leftOut.join(", ")}`] : [])].join("\n");
        return { text, changed: { name: called, link: targetOfBoard(saved) } };
      },
    },
  });
}

/** Without the columns, a layout would be taken for one from before 2026-12-27. Fails in words when there is no such aspect ratio. */
function withColumns(given: Pick<Layout, "screen" | "format" | "cards">): Layout {
  return { ...given, columns: readLayout({ ...given, cards: [] }).columns };
}

/** Gives a key to the cards that have none, which no other card has. */
function withKeys(cards: readonly unknown[]): Card[] {
  const given = cards.map((card) => (typeof card === "object" && card !== null ? card : {}) as Partial<Card>);
  const taken = new Set(given.map(({ key }) => key));
  let number = 0;
  const free = () => {
    while (taken.has(`c${++number}`));
    return `c${number}`;
  };
  return given.map((card) => ({ ...card, key: card.key || free() }) as Card);
}

function problemOf(read: () => unknown): string | undefined {
  try {
    read();
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}

/** A card can be about something that is gone, but an agent that writes an ID which does not exist has guessed. */
async function problemsWithObject(f1: Client, card: Card): Promise<string[]> {
  const linked = card.type === "page-link" ? boardOfTarget(card.to) : undefined;
  const object = card.type === "object" || card.type === "value" ? card.object : linked;
  if (object === undefined) return [];
  const described = await f1.describe(object).catch((error: unknown) => {
    if (error instanceof F1Error && error.code === "not-found") return undefined;
    throw error;
  });
  if (!described) return [`"${object}" does not exist, which the card "${card.key}" is about`];
  if (card.type === "value" && !(card.output in described.outputs)) return [`"${object}" has no output "${card.output}", but ${Object.keys(described.outputs).join(", ") || "none at all"}`];
  if (card.type !== "object" || !card.ports) return [];
  const ports = portsOf(described);
  const unknown = card.ports.filter((wanted) => !ports.some(({ name, label }) => name === wanted || label === wanted));
  return unknown.length === 0 ? [] : [`"${object}" has nothing called ${unknown.map((name) => `"${name}"`).join(", ")} that a card can show, but ${ports.map(({ name }) => name).join(", ") || "nothing at all"}`];
}
