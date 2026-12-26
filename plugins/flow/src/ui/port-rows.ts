import type { PortView } from "./node-view.ts";

/** One row in the table of the ports of a node: what goes in, what comes out, or both when they have the same name. */
export interface PortPair {
  readonly label: string;
  readonly input?: PortView;
  readonly output?: PortView;
}

const nameIn = ({ address }: PortView) => address.slice(address.indexOf(".") + 1);

/**
 * The rows for the ports of a node, in the order of the ports. A call is something that goes in, and never shares a row, since nothing comes out under
 * its name that is the same thing.
 */
export function pairsOf(ports: readonly PortView[]): PortPair[] {
  const isShared = (input: PortView, output: PortView) => input.address.startsWith("inputs.") && output.side === "output" && nameIn(input) === nameIn(output) && input.label === output.label;
  const outputOf = (input: PortView) => ports.find((port) => isShared(input, port));
  return ports.flatMap((port): PortPair[] => {
    if (port.side === "input") return [{ label: port.label, input: port, output: outputOf(port) }];
    return ports.some((input) => isShared(input, port)) ? [] : [{ label: port.label, output: port }];
  });
}
