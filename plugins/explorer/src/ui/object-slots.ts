/**
 * What a plugin has put in the slots of `ObjectTemplate`, for the parts of the object that are deep inside it. The generic look has none. A card, a
 * row and so on ask for their own slot with `useObjectSlots`, and show it with `TemplateSlot`.
 */
import { inject, onBeforeUpdate, provide, shallowRef, type InjectionKey, type Slots } from "vue";
import { isFilled } from "@f1/sdk/vue";
import type { PortInfo } from "@f1/explorer-sdk";
import { useShownObject } from "./use-shown-object.ts";

/** Gives a slot by its name, or `undefined` when it is left out. */
type FindSlot = (name: string) => Slots[string];

const slotsKey: InjectionKey<FindSlot> = Symbol("slots of the object");

/** For the component that has the slots. They can change each time it is drawn, and those who use them are then drawn again too. */
export function provideObjectSlots(slots: Slots): void {
  const drawn = shallowRef(0);
  onBeforeUpdate(() => drawn.value++);
  provide(slotsKey, (name) => (drawn.value, slots[name]));
}

/** For something generic inside a slot. It would otherwise show the same slot again, without an end. */
export function provideNoObjectSlots(): void {
  provide(slotsKey, () => undefined);
}

export interface ObjectSlots {
  find: FindSlot;
  /** What the slots get: the object, and the port if it is about one. */
  dataOf(port?: PortInfo): object;
  /** Whether the slot is filled with nothing, which removes what is in its place. */
  isRemoved(name: string, port?: PortInfo): boolean;
  /** Whether the slot has something to show. */
  isFilled(name: string, port?: PortInfo): boolean;
}

/** Call it in `setup`, and what it returns in the template, since only then is something drawn again when a slot changes. */
export function useObjectSlots(): ObjectSlots {
  const find = inject(slotsKey, () => undefined);
  const shown = useShownObject();
  const dataOf = (port?: PortInfo) => ({ object: shown.object, ...(port && { port }) });
  const hasContent = (name: string, port?: PortInfo) => isFilled(find(name), dataOf(port));
  return { find, dataOf, isFilled: hasContent, isRemoved: (name, port) => find(name) !== undefined && !hasContent(name, port) };
}

/** What a slot is told about a port. */
export function portInfoOf(type: PortInfo["type"], { name, label, description, isPresent }: Omit<PortInfo, "type">): PortInfo {
  return { type, name, label, isPresent, ...(description !== undefined && { description }) };
}
