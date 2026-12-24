/**
 * What a plugin uses to decide how its own objects look in the Explorer. There are only names here, and the Explorer provides what they show, so that
 * a change of its look reaches every plugin at once.
 */
import type { LiveObject } from "@f1/sdk";
import { defineTemplate } from "@f1/sdk/vue";

/** What a slot is told about a port. */
export interface PortInfo {
  /** An event is an output. */
  readonly type: "input" | "output" | "call";
  readonly name: string;
  /** What the user calls it. */
  readonly label: string;
  readonly description?: string;
  /** Whether the object has it right now. One that only its types describe cannot be used. */
  readonly isPresent: boolean;
}

/** What each slot gets: the object as it is now. */
export type ObjectSlot = { object: LiveObject };
export type PortSlot = { object: LiveObject; port: PortInfo };

/**
 * An object in the Explorer. Put it in the component that you give to `fillTemplate`, and fill the slots that are to be different:
 *
 *     <ObjectTemplate>
 *       <template #belowOutputs="{ object }">Measured by {{ object.name }}</template>
 *       <template #calls />
 *     </ObjectTemplate>
 *
 * Left out, a slot has the generic look, and one that is filled with nothing is removed. Those from `top` on only add something. The component itself
 * gets the property `id`.
 */
export const ObjectTemplate = defineTemplate<
  {},
  {
    /** Everything. */
    object: ObjectSlot;
    /** The name, the description, the facts and the errors. */
    header: ObjectSlot;
    /** A whole card. */
    inputs: ObjectSlot;
    outputs: ObjectSlot;
    calls: ObjectSlot;
    events: ObjectSlot;
    /** The parts below the cards. */
    links: ObjectSlot;
    subscribers: ObjectSlot;
    userTags: ObjectSlot;
    configuration: ObjectSlot;
    debug: ObjectSlot;
    /** Between the header and the cards. */
    top: ObjectSlot;
    /** Below a card, also when the card is not there. */
    belowInputs: ObjectSlot;
    belowOutputs: ObjectSlot;
    belowCalls: ObjectSlot;
    belowEvents: ObjectSlot;
    /** At the right of the value or the control of each port. */
    besidePort: PortSlot;
    /** Below each port, with the whole width of the row. */
    belowPort: PortSlot;
    /** After everything else. */
    bottom: ObjectSlot;
    /** One row, such as `output:temperature`. An event is an output. */
    [port: `input:${string}`]: PortSlot;
    [port: `output:${string}`]: PortSlot;
    [port: `call:${string}`]: PortSlot;
  }
>("explorer.object@1");
