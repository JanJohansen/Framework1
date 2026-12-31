/** What a card says about an object besides its ports: whether it is on, with which light, and when it was last seen. It goes by the ports and their types, so it knows nothing about any type of object. */
import { colorText, controlFor, standardTypeOf, valueText, type AnyValueType, type LiveObject } from "@f1/sdk";
import type { IconName } from "@f1/sdk/vue";
import type { CardPort } from "../types/ports.ts";

export interface StateOnCard {
  readonly isOn: boolean;
  /** Whether it gives light. */
  readonly isLamp: boolean;
  /** The colour of the card while it is on, for a style. */
  readonly light: string;
  /** Such as "On, 50 %, 2700 K". It is empty when nobody knows. */
  readonly text: string;
  /** The names of the ports whose values are in the text while it is on, so that nothing else on the card needs to say them. */
  readonly said: readonly string[];
}

/** The port that turns an object on and off, if it has one. */
export const switchOf = (ports: readonly CardPort[]) => ports.find(({ name, input, output }) => name === "on" && input !== undefined && output !== undefined && standardTypeOf(input.valueType).type === "boolean@1");

const unitOf = (port: CardPort) => (port.output?.valueType === undefined ? undefined : standardTypeOf(port.output.valueType as AnyValueType).unit);

/** `valueOf` gives the value of a port by its name. It is `undefined` for what cannot be turned on and off. */
export function stateOnCard(ports: readonly CardPort[], valueOf: (name: string) => unknown): StateOnCard | undefined {
  const port = switchOf(ports);
  if (!port) return undefined;
  const on = valueOf(port.name);
  const isOn = on === true;
  const brightness = ports.find((each) => each.name === "brightness" && unitOf(each) === "%");
  const warmth = ports.find((each) => unitOf(each) === "K");
  const colour = ports.find(({ output }) => output?.valueType !== undefined && controlFor(output.valueType as AnyValueType) === "color");
  const details = [brightness, warmth].flatMap((each) => (each && typeof valueOf(each.name) === "number" ? [valueText(Math.round(valueOf(each.name) as number), each.output!.valueType)] : []));
  const isLamp = [brightness, warmth, colour].some((each) => each !== undefined);
  return {
    isOn,
    isLamp,
    light: (colour && colorText(valueOf(colour.name))) ?? (isLamp ? lightOf(warmth && valueOf(warmth.name)) : "var(--f1-accent)"),
    text: typeof on !== "boolean" ? "" : isOn ? ["On", ...details].join(", ") : "Off",
    said: [brightness, warmth].flatMap((each) => each?.name ?? []),
  };
}

/** In kelvin. The light of a candle, and that of a cloudy day. */
const [warmest, coldest] = [2200, 6500];

/** The colour of a white light, which is as warm as an ordinary bulb when nobody knows. */
function lightOf(kelvin: unknown): string {
  if (typeof kelvin !== "number") return "var(--f1-warm-light)";
  const share = Math.round((Math.min(Math.max(kelvin, warmest), coldest) - warmest) / (coldest - warmest) * 100);
  return `color-mix(in oklab, var(--f1-cold-light) ${share}%, var(--f1-warm-light))`;
}

/** When an object last told a value, which is how one that is offline says since when. That it has no errors is no value: it says so whenever it is announced. */
export function lastSeen(object: Pick<LiveObject, "outputs"> | undefined): number | undefined {
  const times = Object.entries(object?.outputs ?? {}).flatMap(([name, { ts }]) => (ts === undefined || name === "error" ? [] : [ts]));
  return times.length > 0 ? Math.max(...times) : undefined;
}

/** The icon that says what a value is, where there is no room for its name. */
export function iconOfValue(port: CardPort): IconName | undefined {
  const unit = unitOf(port);
  if (unit === "°C") return "warmth";
  return unit === "%" && /humid/i.test(`${port.name} ${port.label}`) ? "drop" : undefined;
}
