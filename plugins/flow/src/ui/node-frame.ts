import { inject, provide, type InjectionKey } from "vue";
import type { DrawnNode } from "../types/flow-graph.ts";
import type { NodeView, PortView } from "./node-view.ts";
import type { Editor } from "./use-editor.ts";

/** What the frame of a node gives to what is inside it. The look of a plugin is between the two, and knows nothing of this. */
export interface NodeFrame {
  readonly editor: Editor;
  readonly node: DrawnNode;
  readonly view: NodeView;
  /** With the keyboard, where there is no pointer to draw a link with. */
  choosePort(port: PortView): void;
}

const frameKey: InjectionKey<NodeFrame> = Symbol("frame of a node");

export function provideNodeFrame(frame: NodeFrame): void {
  provide(frameKey, frame);
}

export function useNodeFrame(): NodeFrame {
  const frame = inject(frameKey);
  if (!frame) throw new Error("This belongs inside a node");
  return frame;
}
