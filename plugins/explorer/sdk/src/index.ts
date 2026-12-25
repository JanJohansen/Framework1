/**
 * What a plugin uses to decide how its own objects look in the Explorer. There are only names here, and the Explorer provides what they show, so that
 * a change of its look reaches every plugin at once.
 */
import type { LiveObject } from "@f1/sdk";
import { defineTemplate } from "@f1/sdk/vue";

/** What a slot is told about a port. */
export interface PortInfo {
  /** An event is an output. */
  readonly role: "input" | "output" | "call";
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
    recording: ObjectSlot;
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

/**
 * An object with everything that the Explorer shows of it, for a view of any plugin, such as the panel beside a flow: its ports with their controls and
 * history, its tags and configuration, and the look that a plugin has made for it. What the user does there happens at once.
 *
 *     <ObjectProperties v-if="isOffered" id="hue/lamp-3" />
 *
 * `useIsOffered(ObjectProperties)` tells whether the Explorer is there. Everything about the object is followed as long as this is on the page.
 */
export const ObjectProperties = defineTemplate<{ id: string }>("explorer.properties@1");

/**
 * The row of one port of the object, as it is in the generic look: with its control, its button or its value. Use it in a slot to put something around
 * it, or in a look that is entirely your own. `role` is `output` also for an event.
 */
export const ObjectPort = defineTemplate<{ role: PortInfo["role"]; name: string }>("explorer.port@1");

/**
 * The box around the ports, with a title. Rows reach its edges, and `spaced` puts some space around anything else:
 *
 *     <Card title="Today" spaced><HistoryGraph output="temperature" /></Card>
 */
export const Card = defineTemplate<{ title: string; count?: number; spaced?: boolean }, { default: {} }>("explorer.card@1");

/** A row in a card, with a name at the left, and anything at the right edge. `below` has the whole width. */
export const Row = defineTemplate<{ name: string; description?: string; dimmed?: boolean }, { default: {}; below: {} }>("explorer.row@1");

/**
 * What has been recorded of an output, as it is in the history window: a graph for a number, a band for a choice or on and off, and a list for
 * everything else. It ends now, and follows what happens. Without `object`, it is about the object that is shown.
 */
export const HistoryGraph = defineTemplate<{ output: string; range?: "hour" | "day" | "week" | "month" | "year"; object?: string }>("explorer.history-graph@1");
