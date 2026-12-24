/** A colour of the type `rgb-color@1`, as the colour control of a browser writes it, such as `#ff000a`. `undefined` when there is none. */
export function colorText(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { red, green, blue } = value as Record<string, unknown>;
  const parts = [red, green, blue].map((part) => (typeof part === "number" ? Math.round(part).toString(16).padStart(2, "0") : undefined));
  return parts.includes(undefined) ? undefined : `#${parts.join("")}`;
}

/** The opposite: the value of what a colour control gives. */
export function colorValue(text: string): { red: number; green: number; blue: number } {
  const part = (start: number) => Number.parseInt(text.slice(start, start + 2), 16);
  return { red: part(1), green: part(3), blue: part(5) };
}
