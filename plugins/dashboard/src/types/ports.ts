/** The ports of an object as a card has them: one for an input and an output with the same name, and one for each call that needs no arguments. */
import { labelOf, standardTypeOf, type AnyValueType, type Described, type LiveObject } from "@f1/sdk";

export interface CardPort {
  readonly name: string;
  readonly label: string;
  readonly description?: string;
  /** Something that is seldom changed, which a card shows only when it is chosen. */
  readonly isAside: boolean;
  readonly input?: { readonly valueType: AnyValueType };
  readonly output?: { readonly valueType?: unknown; readonly isEvent: boolean };
  /** The output is a video, which has no value and is shown as a picture. */
  readonly isVideo?: true;
  readonly isCall: boolean;
}

/** How many ports a card has when nobody has chosen them. */
const usualCount = 3;

/** That a device can be reached is as expected, so it takes no room on a card unless it is chosen. */
const contactPort = "available";

interface AnyPort {
  readonly name?: string;
  readonly description?: string;
  readonly group?: string;
  readonly valueType?: AnyValueType;
  readonly portType?: string;
  readonly arguments?: Readonly<Record<string, { readonly optional?: boolean }>>;
}

/** All that a card can show of an object, in the order that it describes them in, which puts what matters most first. The errors and the debug ports are not among them. */
export function portsOf({ outputs, inputs, calls }: Pick<Described, "outputs" | "inputs" | "calls">): CardPort[] {
  // Of the streams, only a video can be shown.
  const isVideo = ({ portType, valueType }: AnyPort) => portType === "stream" && valueType !== undefined && standardTypeOf(valueType).type === "video@1";
  const isShown = ([name]: [string, AnyPort]) => name !== "error" && !name.startsWith("_");
  const listed = (ports: object, streams: (port: AnyPort) => boolean = () => false) => (Object.entries(ports) as [string, AnyPort][]).filter((each) => isShown(each) && (each[1].portType !== "stream" || streams(each[1])));
  const [ofInputs, ofOutputs] = [new Map(listed(inputs)), new Map(listed(outputs, isVideo))];
  const values = [...new Set([...ofOutputs.keys(), ...ofInputs.keys()])].map((name): CardPort => {
    const [input, output] = [ofInputs.get(name), ofOutputs.get(name)];
    const isEvent = output?.portType === "event";
    return { ...about(name, output ?? input!), ...(input && { input: { valueType: input.valueType! } }), ...(output && { output: { valueType: output.valueType, isEvent }, ...(isVideo(output) && { isVideo: true as const }) }), isCall: false };
  });
  // One with arguments would need a form, which is in the Explorer.
  const withoutArguments = listed(calls).filter(([, call]) => Object.values(call.arguments ?? {}).every(({ optional }) => optional === true));
  return [...values, ...withoutArguments.map(([name, call]): CardPort => ({ ...about(name, call), isCall: true }))];
}

const about = (name: string, { name: label, description, group }: AnyPort) => ({ name, label: label ?? labelOf(name), ...(description !== undefined && { description }), isAside: group !== undefined });

/**
 * The ports that a card shows: those that are `chosen`, or otherwise the first ones that the object has right now. A card of its own chooses by name. A group chooses by label,
 * since the name can be different for each object, such as `number-ceiling_on_level` and `number-window_on_level`, which are both "On level".
 */
export function shownPorts(ports: readonly CardPort[], chosen: readonly string[] | undefined, object: LiveObject | undefined): CardPort[] {
  if (chosen !== undefined) return [...new Set(chosen.flatMap((wanted) => ports.filter(({ name, label }) => name === wanted || label === wanted)))];
  return ports.filter((port) => !port.isAside && port.name !== contactPort && isPresent(port, object)).slice(0, usualCount);
}

/** What the look of a card does with the ports. The generic one does nothing. */
export interface PortsOfLook {
  /** It shows something of its own for the port. */
  isMade(port: CardPort): boolean;
  /** It has taken the port away, so that nobody can choose it either. */
  isRemoved(port: CardPort): boolean;
  /** It has something below the ports, which takes the place of those that it has not mentioned. */
  readonly hasBody: boolean;
}

/** The ports that a user can choose among, and those that are shown: the ones that are `chosen`, or otherwise those that the look begins with. */
export function cardRows(ports: readonly CardPort[], look: PortsOfLook, chosen: readonly string[] | undefined, object: LiveObject | undefined): { available: CardPort[]; shown: CardPort[] } {
  const available = ports.filter((port) => !look.isRemoved(port));
  return { available, shown: chosen === undefined && look.hasBody ? available.filter(look.isMade) : shownPorts(available, chosen, object) };
}

export function isPresent({ name, input, output, isCall, isVideo }: CardPort, object: LiveObject | undefined): boolean {
  if (isVideo) return object !== undefined;
  if (isCall) return object?.calls?.[name] !== undefined;
  return (input !== undefined && object?.inputs?.[name] !== undefined) || (output !== undefined && (output.isEvent || object?.outputs[name] !== undefined));
}
