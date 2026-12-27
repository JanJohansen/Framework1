/**
 * What a plugin uses to decide how its objects look on a dashboard. There are only names here, and the dashboard plugin provides what they show, so that
 * a change of its look reaches every plugin at once.
 */
import { defineTemplate } from "@f1/sdk/vue";

/** What the slot of a port is told about it. */
export interface CardPortInfo {
  /** An event is an output. A port that is both an input and an output is told as what the slot is for. */
  readonly role: "input" | "output" | "call";
  readonly name: string;
  /** What the user calls it. */
  readonly label: string;
  readonly description?: string;
  /** What it is right now. Missing for an event, a call, and before there is one. */
  readonly value?: unknown;
}

/** In pixels. It follows the size that the user gives the card. */
export type CardSpace = { width: number; height: number };

/**
 * A card with an object on a dashboard. Put it in the component that you give to `fillTemplate`, and fill what is to be different:
 *
 *     <CardTemplate>
 *       <template #body="{ width, height }"><Dimmer :lamp="id" :width="width" :height="height" /></template>
 *     </CardTemplate>
 *
 * A slot that is left out is the generic one, and one that is filled with nothing is removed. The component itself gets the property `id`, the ID of the object.
 * While the dashboard is edited, nothing on the card can be used.
 *
 * A type that has a look for a node in a flow does not need one for cards, since a card uses that one.
 */
export const CardTemplate = defineTemplate<
  {
    /** Called when the user clicks the name. Without it, the object is opened in the Explorer. */
    onOpen?: () => void;
    /** The least height of the body, in pixels. When the card is too low, the rows of the ports go first. */
    minHeight?: number;
    /** The body reaches the edges of the card, without the usual space around it. */
    toEdges?: boolean;
  },
  {
    /** Everything on the card, out to its edges. With it, the other slots are not used. */
    card: CardSpace;
    /** The name at the top. */
    heading: { name: string };
    /** The rows of all ports. */
    ports: {};
    /** Below the ports, with all the space that is left. A card with a body has only the ports with a slot of their own. */
    body: CardSpace;
    /** The row of one port, such as `output:temperature`. An event is an output. */
    [port: `input:${string}`]: { port: CardPortInfo };
    [port: `output:${string}`]: { port: CardPortInfo };
    [port: `call:${string}`]: { port: CardPortInfo };
  }
>("dashboard.card@1");
