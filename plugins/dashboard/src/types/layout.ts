import { defineTree, F1Error, type Tree } from "@f1/sdk";
import { columnsOf, leastSize, overlaps, stepsBefore, type Box, type Screen } from "./grid.ts";

/** What a dashboard has on it, which is its output `layout`. */
export interface Layout {
  /** The screen that it is made for, which decides how many columns it has. */
  readonly screen: Screen;
  /** How many columns the places are counted in. A layout without it is from when the grid was coarser, and `inFineGrid` converts it. */
  readonly columns: number;
  /** They never overlap. */
  readonly cards: readonly Card[];
}

/** One card, with its place in the grid. The key tells it from the others on the dashboard. */
export type Card = Box & { readonly key: string } & (ObjectCard | ValueCard | HeadingCard);

/** An object, with its controls or with what a plugin shows for its type. */
export interface ObjectCard {
  readonly kind: "object";
  readonly object: string;
  /** Instead of the name of the object. */
  readonly name?: string;
  /** The names of the ports that are shown, in that order. Without it, they are those that matter most. */
  readonly ports?: readonly string[];
  /** The parts that the user does not want to see. */
  readonly hides?: readonly CardPart[];
  /** The look that the user has chosen when there are several, or `generic`. */
  readonly look?: string;
}

/** What a card has besides its ports. `ports` is for a look that has made something for all of them together, so that they cannot be chosen one by one. */
export const cardParts = ["heading", "ports", "body"] as const;
export type CardPart = (typeof cardParts)[number];

/** One output in large text. */
export interface ValueCard {
  readonly kind: "value";
  readonly object: string;
  readonly output: string;
  /** Instead of the names of the object and the output. */
  readonly name?: string;
  /** The last day is not shown. */
  readonly hidesGraph?: true;
  /** A number is shown as a gauge that goes from the lowest to the highest of these, instead of with its last day. */
  readonly gauge?: GaugeLimits;
}

export interface GaugeLimits {
  readonly min: number;
  readonly max: number;
}

/** A text that divides the dashboard. */
export interface HeadingCard {
  readonly kind: "heading";
  readonly text: string;
}

export const emptyLayout: Layout = { screen: "computer", columns: columnsOf.computer, cards: [] };

export const longestName = 80;
/** Far more than anybody can look at, so that a mistake in a program does not make a page that cannot be opened. */
const mostCards = 200;
const mostRows = 4000;

/** The type of a dashboard, and the object that makes them and has their tree. */
export const boardTypeName = "dashboard.board@1";
export const boardsId = "dashboard/dashboards";

export type BoardTree = Tree<"board">;
export const boardTree = defineTree("board");

const invalid = (reason: string) => new F1Error("invalid", reason);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

/** The same dashboard in the grid of today, when it was saved in the coarser one. The page needs it too, since it can show what the plugin server has not converted yet. */
export function inFineGrid(layout: Layout): Layout {
  if (layout.columns !== undefined) return layout;
  return { screen: layout.screen, columns: columnsOf[layout.screen], cards: layout.cards.map((card) => ({ ...card, ...finer(card) })) };
}
const finer = ({ x, y, width, height }: Box): Box => ({ x: x * stepsBefore, y: y * stepsBefore, width: width * stepsBefore, height: height * stepsBefore });

/** Reads what a dashboard is to have, or refuses it with the reason. What does not belong in it is left out. */
export function readLayout(value: unknown): Layout {
  if (!isRecord(value) || !Array.isArray(value.cards) || !isText(value.screen)) throw invalid("A dashboard must have a screen and a list of cards");
  if (!Object.hasOwn(columnsOf, value.screen)) throw invalid("The screen must be phone, tablet or computer");
  const screen = value.screen as Screen;
  if (value.cards.length > mostCards) throw invalid(`A dashboard can have at most ${mostCards} cards`);
  const columns = columnsOf[screen];
  if (value.columns !== undefined && value.columns !== columns) throw invalid(`A dashboard for this screen has ${columns} columns`);
  const cards = value.cards.map((card) => readCard(card, columns, value.columns === undefined));
  if (new Set(cards.map(({ key }) => key)).size < cards.length) throw invalid("Two cards have the same key");
  cards.forEach((card, index) => {
    const other = cards.slice(0, index).find((each) => overlaps(each, card));
    if (other) throw invalid(`The cards "${other.key}" and "${card.key}" overlap`);
  });
  return { screen, columns, cards };
}

function readCard(value: unknown, columns: number, isCoarse: boolean): Card {
  if (!isRecord(value) || !isText(value.key)) throw invalid("Each card must have a key");
  const { key } = value;
  const given = value as unknown as Box;
  if (![given.x, given.y, given.width, given.height].every(Number.isSafeInteger) || given.x < 0 || given.y < 0) throw invalid(`The place and the size of the card "${key}" must be whole numbers`);
  const { x, y, width, height } = isCoarse ? finer(given) : given;
  if (width < leastSize || height < leastSize) throw invalid(`The card "${key}" must have at least ${leastSize} columns and rows`);
  if (x + width > columns || y + height > mostRows) throw invalid(`The card "${key}" is outside the grid`);
  return { key, x, y, width, height, ...contentOf(value, key) };
}

function contentOf(value: Record<string, unknown>, key: string): ObjectCard | ValueCard | HeadingCard {
  const { kind, object, name, ports, hides, look, output, hidesGraph, gauge, text } = value;
  if (kind === "heading") {
    if (typeof text !== "string" || text.length > longestName) throw invalid(`The heading "${key}" must have a text of at most ${longestName} letters`);
    return { kind, text };
  }
  if (kind !== "object" && kind !== "value") throw invalid(`The card "${key}" has a kind that does not exist`);
  if (!isText(object)) throw invalid(`The card "${key}" must have the ID of an object`);
  if (name !== undefined && (typeof name !== "string" || name.length > longestName)) throw invalid(`The name of the card "${key}" must be a text of at most ${longestName} letters`);
  const named = { object, ...(isText(name) && { name }) };
  if (kind === "value") {
    if (!isText(output)) throw invalid(`The card "${key}" must have the name of an output`);
    if (gauge !== undefined && !(isRecord(gauge) && Number.isFinite(gauge.min) && Number.isFinite(gauge.max) && (gauge.min as number) < (gauge.max as number))) throw invalid(`The gauge of the card "${key}" must have a lowest value and a higher highest one`);
    const limits = gauge as unknown as GaugeLimits | undefined;
    return { kind, ...named, output, ...(hidesGraph === true && { hidesGraph: true as const }), ...(limits && { gauge: { min: limits.min, max: limits.max } }) };
  }
  if (ports !== undefined && !(Array.isArray(ports) && ports.every(isText))) throw invalid(`The ports of the card "${key}" must be a list of names`);
  if (hides !== undefined && !(Array.isArray(hides) && hides.every((part) => cardParts.includes(part)))) throw invalid(`What the card "${key}" hides must be a list of ${cardParts.join(", ")}`);
  return { kind, ...named, ...(ports !== undefined && { ports: ports as string[] }), ...(Array.isArray(hides) && hides.length > 0 && { hides: cardParts.filter((part) => hides.includes(part)) }), ...(isText(look) && { look }) };
}
