/**
 * The aspect ratios that a dashboard can be made for. The aspect ratio of a screen matters and not its resolution, since a dashboard is drawn at the size that is here, and then made
 * larger or smaller as a whole until it fills the width of the screen.
 */

/** The screen that a dashboard is made for. */
export type Screen = "phone" | "tablet" | "computer";

export interface AspectRatio {
  /** The width and the height to each other, so `16:10` is landscape and `10:16` is portrait. */
  readonly name: string;
  /** How large the whole screen is drawn, in pixels. */
  readonly width: number;
  readonly height: number;
  readonly columns: number;
}

/** What a dashboard has around its cards, in pixels. It belongs to what is made larger or smaller. */
export const edge = 12;

/** The first one of each is what a dashboard begins with. A column is about 40 pixels wide on a tablet and a computer, and about 25 on a phone. */
const aspectRatios: Readonly<Record<Screen, readonly AspectRatio[]>> = {
  phone: [
    { name: "9:19.5", width: 390, height: 844, columns: 16 },
    { name: "19.5:9", width: 844, height: 390, columns: 32 },
    { name: "9:16", width: 360, height: 640, columns: 16 },
    { name: "16:9", width: 640, height: 360, columns: 24 },
  ],
  tablet: [
    { name: "16:10", width: 1280, height: 800, columns: 32 },
    { name: "10:16", width: 800, height: 1280, columns: 20 },
    { name: "16:9", width: 1280, height: 720, columns: 32 },
    { name: "9:16", width: 720, height: 1280, columns: 18 },
    { name: "4:3", width: 1280, height: 960, columns: 32 },
    { name: "3:4", width: 960, height: 1280, columns: 24 },
  ],
  computer: [
    { name: "16:9", width: 1920, height: 1080, columns: 48 },
    { name: "9:16", width: 1080, height: 1920, columns: 27 },
    { name: "16:10", width: 1920, height: 1200, columns: 48 },
    { name: "10:16", width: 1200, height: 1920, columns: 30 },
  ],
};
/** The columns of the widest dashboard. */
export const mostColumns = Math.max(...Object.values(aspectRatios).flatMap((all) => all.map(({ columns }) => columns)));

export const isScreen = (value: unknown): value is Screen => typeof value === "string" && Object.hasOwn(aspectRatios, value);
export const aspectRatiosOf = (screen: Screen): readonly AspectRatio[] => aspectRatios[screen];
export const findAspectRatio = (screen: Screen, name: unknown): AspectRatio | undefined => aspectRatios[screen].find((aspectRatio) => aspectRatio.name === name);

/** The aspect ratio of a dashboard, or what its screen begins with when it has none that exists. */
export const aspectRatioOf = ({ screen, format }: { readonly screen: Screen; readonly format?: string }): AspectRatio => findAspectRatio(screen, format) ?? aspectRatios[screen][0]!;

export const isPortrait = ({ width, height }: AspectRatio): boolean => height > width;
/** What a screen becomes when it is turned. */
export const turned = (screen: Screen, aspectRatio: AspectRatio): AspectRatio => findAspectRatio(screen, aspectRatio.name.split(":").reverse().join(":"))!;
/** What a user calls it, such as `16:10, portrait`. The larger number is always first, since that is how screens are sold. */
export const titleOf = (aspectRatio: AspectRatio): string => `${proportionOf(aspectRatio)}, ${isPortrait(aspectRatio) ? "portrait" : "landscape"}`;
/** The same for both directions, such as `16:10`. */
export const proportionOf = (aspectRatio: AspectRatio): string => (isPortrait(aspectRatio) ? aspectRatio.name.split(":").reverse().join(":") : aspectRatio.name);
