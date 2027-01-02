/**
 * What a plugin uses to decide what its nodes look like in a flow. There are only names and types here, and the flow editor provides what they show, so
 * that a change of its look reaches every plugin at once.
 */
import type { LiveObject } from "@f1/sdk";
import { defineTemplate } from "@f1/sdk/vue";
import type { Component } from "vue";

/** An output that is linked to an input of the node. */
export interface NodeSource {
  /** Such as `hue/lamp-3:outputs.on`. It can be that of a block that has not been deployed, and then there is nothing there yet. */
  readonly address: string;
  /** What the user calls the node that it is on. */
  readonly nodeName: string;
  /** What the user calls the output. */
  readonly label: string;
  /** Missing while nobody knows. */
  readonly valueType?: unknown;
}

/** What the component of a look gets as its property `node`. All of it is as it is now, and changes with the node. */
export interface NodeInfo {
  /** The object that the node shows, which is also there when it does not exist yet. */
  readonly objectId: string;
  /** Missing while the object does not exist, such as a block that has not been deployed. Of a block, it has only the inputs and outputs. */
  readonly object?: LiveObject;
  /** What the user calls the node. */
  readonly name: string;
  /** Those of a block, as they are in the flow graph, also before it is deployed. Those that nobody has changed are there too. */
  readonly settings: Readonly<Record<string, unknown>>;
  /** The outputs that are linked to each input, by the name of the input. Only for inputs that have a link. */
  readonly sources: Readonly<Record<string, readonly NodeSource[]>>;
  readonly isSelected: boolean;
  /** Whether the user can change the flow graph. Somebody who cannot may still use what is in it. */
  readonly canEdit: boolean;
}

/** What the slot of a port is told about it. */
export interface NodePort {
  /** An event is an output. */
  readonly role: "input" | "output" | "call";
  readonly name: string;
  /** What the user calls it. */
  readonly label: string;
  readonly description?: string;
  /** What it is right now. Missing for an event, a call, and before there is one. */
  readonly value?: unknown;
}

/** In the pixels of the flow graph, which do not change when the user zooms. */
export type NodeSpace = { width: number; height: number };

/**
 * A node in a flow. Put it in the component that you give to `fillTemplate`, and fill the slots that are to be different:
 *
 *     <NodeTemplate :min-height="80">
 *       <template #body="{ width, height }"><Gauge :width="width" :height="height" /></template>
 *       <template #inputs />
 *     </NodeTemplate>
 *
 * Left out, a slot has the default UI, and one that is filled with nothing is removed. A port that has a link is always there. Dragging what is in a slot
 * moves the node, also when it is a button, while fields, sliders and what has the attribute `data-own-pointer` keep the pointer for themselves.
 * What scrolls has the attribute `data-own-wheel`, since the wheel would otherwise zoom.
 * The component itself gets the property `node`, which is a `NodeInfo`.
 */
export const NodeTemplate = defineTemplate<
  {
    /** How small the body can be, or the whole node when the slot `node` is filled. Without `minHeight`, there is no space for a body. */
    minWidth?: number;
    minHeight?: number;
    /** The ports have no rows, and only their marks are at the edges, beside the body. It is always so when the slot `node` is filled. */
    marksOnly?: boolean;
  },
  {
    /** Everything inside the frame. */
    node: NodeSpace;
    /** The heading, and its two parts. */
    heading: {};
    icon: {};
    title: {};
    /** The rows of all ports of a type. */
    inputs: {};
    calls: {};
    outputs: {};
    /** Below the ports, with all the space that is left. */
    body: NodeSpace;
    /** What is beside the mark of one port, such as `output:temperature`. An event is an output. */
    [port: `input:${string}`]: { port: NodePort };
    [port: `call:${string}`]: { port: NodePort };
    [port: `output:${string}`]: { port: NodePort };
  }
>("flow.node@1");

/**
 * The look of a node outside a flow, on a card of a dashboard. The flow plugin offers it, since it knows what a block has linked to it and how it is set. It
 * shows the slots of `NodeTemplate` in those of `CardTemplate`, so it belongs inside something that provides that one. `look` is the component of the look, and
 * `name` is what the user calls the card. `onFailed` is called with the reason when the look cannot be drawn.
 *
 * `useIsOffered(NodeOnCard)` tells whether the plugin is there.
 */
export const NodeOnCard = defineTemplate<{ id: string; look: Component; name?: string; onFailed?: (reason: string) => void }>("flow.node-on-card@1");

/** An object that has just been made for a flow, or that was there already. */
export interface NewNodeObject {
  readonly id: string;
  /** What the node is called. */
  readonly name: string;
  /** The ports that the node shows from the start besides its main ones, such as `calls.say`. */
  readonly shown?: readonly string[];
  /** Main ports that it does not show from the start, such as `inputs.model`. The user can change both. */
  readonly hidden?: readonly string[];
}

/**
 * An entry in the list of blocks in the flow editor, which makes an object of the plugin and puts it in the flow. It is for something that is made for a flow, such as a voice that speaks. An object that
 * exists anyway, such as a lamp, is among the objects without this. Put one or more in a component, and give that to `fillTemplate` with the type of what it makes:
 *
 *     <NewNodeTemplate title="Text to speech" description="Says a text" category="Audio" :make="makeTextToSpeech" />
 *
 * `make` is called when the user has clicked the entry or dropped it in the flow graph. When it fails, the flow editor shows the reason. The object belongs to the plugin, and is
 * still there when the node is removed. The component is there while the list is, and what else it shows is not seen.
 */
export const NewNodeTemplate = defineTemplate<{
  title: string;
  /** What is shown when it is pointed at, and is searched too. */
  description: string;
  /** What it is listed under, such as Audio. */
  category: string;
  /** The path of a drawing of 24 by 24, as for `Icon`. */
  picture?: string;
  make: () => Promise<NewNodeObject>;
}>("flow.new-node@1");
