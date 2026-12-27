/**
 * The formats that a dashboard can be made for. The format of a screen matters and not its resolution, since a dashboard is drawn at the size that is here, and then made
 * larger or smaller as a whole until it fills the width of the screen.
 */

/** The screen that a dashboard is made for. */
export type Screen = "phone" | "tablet" | "computer";

export interface Format {
  /** The width and the height to each other, so `16:10` is lying and `10:16` is upright. */
  readonly name: string;
  /** How large the whole screen is drawn, in pixels. */
  readonly width: number;
  readonly height: number;
  readonly columns: number;
}

/** What a dashboard has around its cards, in pixels. It belongs to what is made larger or smaller. */
export const edge = 12;

/** The first one of each is what a dashboard begins with. A column is about 40 pixels wide on a tablet and a computer, and about 25 on a phone. */
const formats: Readonly<Record<Screen, readonly Format[]>> = {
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
export const mostColumns = Math.max(...Object.values(formats).flatMap((all) => all.map(({ columns }) => columns)));

export const isScreen = (value: unknown): value is Screen => typeof value === "string" && Object.hasOwn(formats, value);
export const formatsOf = (screen: Screen): readonly Format[] => formats[screen];
export const findFormat = (screen: Screen, name: unknown): Format | undefined => formats[screen].find((format) => format.name === name);

/** The format of a dashboard, or what its screen begins with when it has none that exists. */
export const formatOf = ({ screen, format }: { readonly screen: Screen; readonly format?: string }): Format => findFormat(screen, format) ?? formats[screen][0]!;

export const isUpright = ({ width, height }: Format): boolean => height > width;
/** What a screen becomes when it is turned. */
export const turned = (screen: Screen, format: Format): Format => findFormat(screen, format.name.split(":").reverse().join(":"))!;
/** What a user calls it, such as `16:10, upright`. The larger number is always first, since that is how screens are sold. */
export const titleOf = (format: Format): string => `${proportionOf(format)}, ${isUpright(format) ? "upright" : "lying"}`;
/** The same for both directions, such as `16:10`. */
export const proportionOf = (format: Format): string => (isUpright(format) ? format.name.split(":").reverse().join(":") : format.name);
