/** A colour of the type `rgb-color@1`, as a browser writes it, such as `#ff000a`. `undefined` when there is none. */
export function colorText(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { red, green, blue } = value as Record<string, unknown>;
  const parts = [red, green, blue].map((part) => (typeof part === "number" ? hexOf(part) : undefined));
  return parts.includes(undefined) ? undefined : `#${parts.join("")}`;
}

/** The opposite: the value of a colour that is written as a browser writes it. */
export function colorValue(text: string): { red: number; green: number; blue: number } {
  const part = (start: number) => Number.parseInt(text.slice(start, start + 2), 16);
  return { red: part(1), green: part(3), blue: part(5) };
}

/**
 * Where a colour is in the field that it is chosen from. There is nothing for how bright it is, since that is an input of its own,
 * and all colours in the field are as bright as they can be.
 */
export interface ColorPlace {
  /** From 0 to 360 degrees, from red over green and blue and back to red. */
  readonly hue: number;
  /** From 0, which is white, to 1, which is the full colour. */
  readonly strength: number;
}

/** The place of a colour. A dark one has the place of the bright one, and white, grey and black are at the start of the top edge. */
export function placeOfColor(text: string): ColorPlace {
  const { red, green, blue } = colorValue(text);
  const highest = Math.max(red, green, blue);
  const spread = highest - Math.min(red, green, blue);
  if (spread === 0) return { hue: 0, strength: 0 };
  const sixth = highest === red ? ((green - blue) / spread + 6) % 6 : highest === green ? (blue - red) / spread + 2 : (red - green) / spread + 4;
  return { hue: sixth * 60, strength: spread / highest };
}

/** The colour at a place in the field. */
export function colorAt({ hue, strength }: ColorPlace): string {
  // Each part is full for a third of the circle, gone for another, and changes evenly in between. They differ only in where they start.
  const part = (start: number) => {
    const position = (start + hue / 60) % 6;
    const missing = Math.max(0, Math.min(position, 4 - position, 1));
    return hexOf(255 * (1 - strength * missing));
  };
  return `#${part(5)}${part(3)}${part(1)}`;
}

/** The colours that can be chosen with one click. The first is what most lamps are used with. */
export const readyColors = [
  { color: "#ffb46b", name: "Warm white" },
  { color: "#ffffff", name: "White" },
  { color: "#ff3b30", name: "Red" },
  { color: "#ff9500", name: "Orange" },
  { color: "#3bff66", name: "Green" },
  { color: "#2ec4ff", name: "Light blue" },
  { color: "#3355ff", name: "Blue" },
  { color: "#c04dff", name: "Purple" },
  { color: "#ff5fa8", name: "Pink" },
] as const;

function hexOf(part: number): string {
  return Math.round(part).toString(16).padStart(2, "0");
}
