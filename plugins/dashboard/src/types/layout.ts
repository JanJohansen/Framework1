import { defineTree, F1Error, type Tree } from "@f1/sdk";
import { findAspectRatio, aspectRatioOf, aspectRatiosOf, isScreen, mostColumns, type Screen } from "./aspect-ratio.ts";
import { leastSize, overlaps, stepsBefore, type Box } from "./grid.ts";
import { isIcon, type IconName } from "./icons.ts";
import { isTarget } from "./page-link.ts";

/** What a dashboard has on it, which is its output `layout`. */
export interface Layout {
  /** The screen that it is made for. */
  readonly screen: Screen;
  /** The name of the aspect ratio of that screen, such as `16:10`, or `10:16` when it is portrait. It decides how many columns there are. A layout from before aspect ratios has none, and `converted` adds it. */
  readonly format: string;
  /** How many columns the places are counted in. A layout without it is from when the grid was coarser, and `converted` converts it. */
  readonly columns: number;
  /** They never overlap. */
  readonly cards: readonly Card[];
}

/** One card, with its place in the grid. The key tells it from the others on the dashboard. */
export type Card = Box & { readonly key: string } & CardContent;
export type CardContent = ObjectCard | ValueCard | HeadingCard | PageLinkCard | GroupCard;

/** An object, with its controls or with what a plugin shows for its type. */
export interface ObjectCard {
  readonly type: "object";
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
  readonly type: "value";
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
  readonly type: "heading";
  readonly text: string;
}

/** A button that leads to another page. */
export interface PageLinkCard {
  readonly type: "page-link";
  /** A place in F1, such as `#/dashboard/board-3`, or a page on the web. Missing until the user has chosen. */
  readonly to?: string;
  /** Instead of the name of the dashboard, or the address. */
  readonly name?: string;
  readonly icon?: IconName;
  /** How large the name and the icon are. Without it, the name is as large as other texts. */
  readonly textSize?: TextSize;
}

export const textSizes = ["small", "large", "largest"] as const;
export type TextSize = (typeof textSizes)[number];

/** Finds its objects by itself, and shows each as a small card. It is higher than the user has made it when it has to be. */
export interface GroupCard {
  readonly type: "group";
  /** Instead of what it shows, in words. */
  readonly name?: string;
  readonly hidesName?: true;
  readonly find: GroupFind;
  /** The IDs of objects that fit, but that the user does not want to see. */
  readonly leavesOut?: readonly string[];
  readonly each: GroupEach;
  /** The tag that divides it, such as `room`. There is a heading for each of its values. */
  readonly headings?: string;
  /** What its name has beside it, such as the temperature of the room. */
  readonly values?: readonly ShownValue[];
}

/** One output of an object. */
export interface ShownValue {
  readonly object: string;
  readonly output: string;
}

/** What an object must be to be in a group. It must fit all that is there. */
export interface GroupFind {
  /** A shared type, such as `light@1`. */
  readonly type?: string;
  /** The name of the plugin or other client that it comes from. */
  readonly owner?: string;
  /** The value of each tag, such as `{ room: "Kitchen" }`. */
  readonly tags?: Readonly<Record<string, string>>;
  /** The ID of a flow that it is in. */
  readonly flow?: string;
}

/** What is the same for every object in a group: the size of its card, in steps of the grid, and what that shows, as in `ObjectCard`. */
export interface GroupEach extends Pick<ObjectCard, "hides"> {
  /** The labels of the ports that are shown, and not their names, since these can be different for each object. */
  readonly ports?: readonly string[];
  readonly width: number;
  readonly height: number;
  readonly look?: "generic";
}

export const emptyLayout: Layout = { screen: "computer", format: "16:9", columns: 48, cards: [] };

export const longestName = 80;
/** More would not be read at a glance. */
export const mostValues = 6;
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

/**
 * The same dashboard as it is saved today. An earlier version had groups that knew only the tag `room`, one before that had no aspect ratio, and one before that had a coarser
 * grid and called the type of a card `kind`. The page needs it
 * too, since it can show what the plugin server has not converted yet.
 */
export function converted(layout: Layout): Layout {
  const isCoarse = layout.columns === undefined;
  if (!isCoarse && layout.format !== undefined && !layout.cards.some((card) => "kind" in card || knowsOnlyRooms(card) || hasEarlierType(card))) return layout;
  const cards = layout.cards.map((card) => {
    const { kind, ...rest } = card as Card & { readonly kind?: string };
    return { ...withPresentType(withTags(rest)), ...(kind !== undefined && { type: kind }), ...(isCoarse && finer(card)) } as Card;
  });
  const aspectRatio = aspectRatioOf(layout);
  return { screen: layout.screen, format: aspectRatio.name, columns: aspectRatio.columns, cards };
}
/** A group from when it could only find a room and be divided by rooms. */
interface GroupWithRooms {
  readonly find?: { readonly room?: unknown };
  readonly byRoom?: unknown;
}
const knowsOnlyRooms = (card: object) => (card as GroupWithRooms).byRoom !== undefined || (card as GroupWithRooms).find?.room !== undefined;
/** The same card with the tag `room` where it only knew rooms. */
function withTags<Given extends object>(card: Given): Given {
  if (!knowsOnlyRooms(card)) return card;
  const { byRoom, find, ...others } = card as GroupWithRooms & { readonly find?: Record<string, unknown> };
  const { room, ...found } = find ?? {};
  return { ...others, find: { ...found, ...(room !== undefined && { tags: { room } }) }, ...(byRoom === true && { headings: "room" }) } as unknown as Given;
}
/** Types that got another name 2026-12-31, by the earlier one. The dashboard plugin otherwise knows no other plugin, but nobody else can change what it has saved. */
const renamedTypes: Readonly<Record<string, string>> = { "speech.speaker@1": "speech.text-to-speech@1", "speech.listener@1": "speech.speech-to-text@1", "speech.browser@1": "audio.browser@1" };
const earlierTypeIn = (card: object) => {
  const type = (card as { readonly find?: { readonly type?: unknown } }).find?.type;
  return typeof type === "string" && Object.hasOwn(renamedTypes, type) ? type : undefined;
};
const hasEarlierType = (card: object) => earlierTypeIn(card) !== undefined;
/** The same card, which finds the objects under the name that their type has now. */
function withPresentType<Given extends object>(card: Given): Given {
  const type = earlierTypeIn(card);
  return type === undefined ? card : { ...card, find: { ...(card as { readonly find?: object }).find, type: renamedTypes[type] } };
}
const finer = ({ x, y, width, height }: Box): Box => ({ x: x * stepsBefore, y: y * stepsBefore, width: width * stepsBefore, height: height * stepsBefore });

/** Reads what a dashboard is to have, or refuses it with the reason. What does not belong in it is left out. */
export function readLayout(value: unknown): Layout {
  if (!isRecord(value) || !Array.isArray(value.cards) || !isText(value.screen)) throw invalid("A dashboard must have a screen and a list of cards");
  const { screen } = value;
  if (!isScreen(screen)) throw invalid("The screen must be phone, tablet or computer");
  // A page that was open before F1 was updated, and other programs, need not say it.
  const aspectRatio = value.format === undefined ? aspectRatioOf({ screen }) : findAspectRatio(screen, value.format);
  if (!aspectRatio) throw invalid(`The aspect ratio for this screen must be ${aspectRatiosOf(screen).map(({ name }) => name).join(", ")}`);
  if (value.cards.length > mostCards) throw invalid(`A dashboard can have at most ${mostCards} cards`);
  const { columns } = aspectRatio;
  if (value.columns !== undefined && value.columns !== columns) throw invalid(`A dashboard with this aspect ratio has ${columns} columns`);
  const cards = value.cards.map((card) => readCard(card, columns, value.columns === undefined));
  if (new Set(cards.map(({ key }) => key)).size < cards.length) throw invalid("Two cards have the same key");
  cards.forEach((card, index) => {
    const other = cards.slice(0, index).find((each) => overlaps(each, card));
    if (other) throw invalid(`The cards "${other.key}" and "${card.key}" overlap`);
  });
  return { screen, format: aspectRatio.name, columns, cards };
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

function contentOf(value: Record<string, unknown>, key: string): CardContent {
  const { object, name, look, output, hidesGraph, gauge, text } = value;
  // A page that was open before F1 was updated still says `kind`.
  const type = value.type ?? value.kind;
  if (type === "heading") {
    if (typeof text !== "string" || text.length > longestName) throw invalid(`The heading "${key}" must have a text of at most ${longestName} letters`);
    return { type, text };
  }
  if (type !== "object" && type !== "value" && type !== "page-link" && type !== "group") throw invalid(`The card "${key}" has a type that does not exist`);
  if (name !== undefined && (typeof name !== "string" || name.length > longestName)) throw invalid(`The name of the card "${key}" must be a text of at most ${longestName} letters`);
  const ownName = isText(name) && { name };
  if (type === "page-link") {
    if (value.to !== undefined && !isTarget(value.to)) throw invalid(`The page link "${key}" must lead to a place in F1, which begins with #/, or to an address that begins with http:// or https://`);
    const { icon, textSize } = value;
    if (icon !== undefined && !isIcon(icon)) throw invalid(`The page link "${key}" has an icon that does not exist`);
    if (textSize !== undefined && !textSizes.includes(textSize as TextSize)) throw invalid(`The size of the text of the page link "${key}" must be ${textSizes.join(", ")}`);
    return { type, ...(value.to !== undefined && { to: value.to }), ...ownName, ...(icon !== undefined && { icon }), ...(textSize !== undefined && { textSize: textSize as TextSize }) };
  }
  if (type === "group") return { type, ...ownName, ...groupOf(withPresentType(withTags(value)), key) };
  if (!isText(object)) throw invalid(`The card "${key}" must have the ID of an object`);
  const named = { object, ...ownName };
  if (type === "value") {
    if (!isText(output)) throw invalid(`The card "${key}" must have the name of an output`);
    if (gauge !== undefined && !(isRecord(gauge) && Number.isFinite(gauge.min) && Number.isFinite(gauge.max) && (gauge.min as number) < (gauge.max as number))) throw invalid(`The gauge of the card "${key}" must have a lowest value and a higher highest one`);
    const limits = gauge as unknown as GaugeLimits | undefined;
    return { type, ...named, output, ...(hidesGraph === true && { hidesGraph: true as const }), ...(limits && { gauge: { min: limits.min, max: limits.max } }) };
  }
  return { type, ...named, ...shownParts(value, key), ...(isText(look) && { look }) };
}

function groupOf(value: Record<string, unknown>, key: string): Omit<GroupCard, "type" | "name"> {
  const { find, leavesOut, each, headings, hidesName, values } = value;
  if (!isRecord(find) || !findNames.every((name) => find[name] === undefined || isText(find[name]))) throw invalid(`The group "${key}" must say what it finds, with texts`);
  const { tags } = find;
  if (tags !== undefined && !(isRecord(tags) && Object.values(tags).every(isText))) throw invalid(`The tags that the group "${key}" finds must each have a text`);
  if (headings !== undefined && !isText(headings)) throw invalid(`What divides the group "${key}" must be the name of a tag`);
  if (values !== undefined && !(Array.isArray(values) && values.length <= mostValues && values.every((shown) => isRecord(shown) && isText(shown.object) && isText(shown.output)))) throw invalid(`The values in the heading of the group "${key}" must be a list of at most ${mostValues}, each with an object and an output`);
  if (leavesOut !== undefined && !(Array.isArray(leavesOut) && leavesOut.every(isText))) throw invalid(`What the group "${key}" leaves out must be a list of IDs`);
  if (!isRecord(each) || ![each.width, each.height].every((size) => Number.isSafeInteger(size) && (size as number) >= leastSize && (size as number) <= mostSteps)) {
    throw invalid(`The cards in the group "${key}" must be from ${leastSize} to ${mostSteps} steps wide and high`);
  }
  return {
    ...(hidesName === true && { hidesName }),
    find: { ...Object.fromEntries(findNames.filter((name) => find[name] !== undefined).map((name) => [name, find[name]])), ...(tags !== undefined && Object.keys(tags).length > 0 && { tags: tags as Record<string, string> }) },
    ...(Array.isArray(leavesOut) && leavesOut.length > 0 && { leavesOut }),
    each: { width: each.width as number, height: each.height as number, ...shownParts(each, key), ...(each.look === "generic" && { look: each.look }) },
    ...(headings !== undefined && { headings }),
    ...(Array.isArray(values) && values.length > 0 && { values: values.map(({ object, output }: ShownValue) => ({ object, output })) }),
  };
}
const findNames = ["type", "owner", "flow"] as const;
/** The largest size of the cards in a group, which is the width of the widest dashboard. */
export const mostSteps = mostColumns;

/** The ports and the parts that the user has chosen for a card with an object, or for all those in a group. */
function shownParts({ ports, hides }: Record<string, unknown>, key: string): Pick<ObjectCard, "ports" | "hides"> {
  if (ports !== undefined && !(Array.isArray(ports) && ports.every(isText))) throw invalid(`The ports of the card "${key}" must be a list of names`);
  if (hides !== undefined && !(Array.isArray(hides) && hides.every((part) => cardParts.includes(part)))) throw invalid(`What the card "${key}" hides must be a list of ${cardParts.join(", ")}`);
  return { ...(ports !== undefined && { ports: ports as string[] }), ...(Array.isArray(hides) && hides.length > 0 && { hides: cardParts.filter((part) => hides.includes(part)) }) };
}
