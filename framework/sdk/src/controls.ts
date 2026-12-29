import type { Choice } from "./define.ts";
import { defineTemplate } from "./templates.ts";
import type { TreePlace } from "./tree.ts";
import type { AnyValueType, RgbColor } from "./value-types.ts";

/**
 * The controls of the common look, for anything that a user sets. They work alike: `label` is what a screen reader reads, `v-model` holds the value,
 * which is `undefined` until something is set, and `disabled` turns them off. Only the names are here, and the page provides the components, so that
 * a change of the look reaches every plugin at once, and so does [a control of the app](../../../docs/design/framework-and-apps.md#replacing-a-control). The styles of a plugin do not change them.
 */
export interface ControlProperties<Value> {
  label: string;
  /** For a `<label>` that belongs to it. */
  id?: string;
  modelValue?: Value;
  disabled?: boolean;
  "onUpdate:modelValue"?: (value: Value) => void;
}

/** On or off. It keeps showing the value that it is given, so a switch that asks a lamp for something moves when the lamp does. */
export const SwitchControl = defineTemplate<ControlProperties<boolean>>("f1.switch@1");

/** A number between two others, with the value beside it. There is a new value when the user lets go, and not all the way. */
export const SliderControl = defineTemplate<ControlProperties<number> & { min: number; max: number; step?: number; unit?: string }>("f1.slider@1");

/** One of several values, which are shown by their names. */
export const ChoiceControl = defineTemplate<ControlProperties<string> & { choices: readonly Choice[] }>("f1.choice@1");

/** A colour of the type `rgb-color@1`, in a menu that opens below. What is around it must have a `position`, as the rows of the Explorer have. */
export const ColorControl = defineTemplate<ControlProperties<RgbColor>>("f1.color@1");

/**
 * The control that fits a value type: the one that a plugin has made for it with `defineValueLook`, one of the others, or a box for a number or a text. There is a new value for each letter that is typed in a text,
 * and `controlFor` tells whether it is one. What is typed can be something that does not fit the type, which `problemWithValue` finds.
 */
export const ValueControl = defineTemplate<ControlProperties<unknown> & { valueType: AnyValueType }>("f1.value@1");

/**
 * Tabs, of which one is shown at a time. `v-model` holds the `value` of the tab that is open, and the default slot is what is in it:
 *
 *     <TabsControl v-model="tab" label="Parts of the lamp" :tabs="[{ value: 'control', name: 'Control' }]">…</TabsControl>
 */
export const TabsControl = defineTemplate<{ label: string; tabs: readonly { value: string; name: string }[]; modelValue?: string; "onUpdate:modelValue"?: (value: string) => void }, { default: {} }>("f1.tabs@1");

/** What a tree shows: a folder, which has `items`, or something in one. */
export interface TreeEntry {
  /** The key of the folder, or the ID of the object. */
  readonly key: string;
  readonly name: string;
  readonly items?: readonly TreeEntry[];
  /** What is said when the mouse rests on it. Without it, that is the name. */
  readonly hint?: string;
  readonly isDisabled?: boolean;
}

/** What a tree asks for. Each of them can fail, and the tree says why. */
export interface TreeActions {
  /** Left out when new ones are made in another way. */
  add?(name: string, inside?: string): Promise<unknown>;
  rename(key: string, name: string): Promise<unknown>;
  remove(key: string): Promise<unknown>;
  addFolder(name: string, inside?: string): Promise<unknown>;
  renameFolder(folder: string, name: string): Promise<unknown>;
  removeFolder(folder: string): Promise<unknown>;
  move(key: string, place: TreePlace): Promise<unknown>;
}

/**
 * A tree of folders that the user organises, by dragging or from the menu of each entry. The plugin has the tree, such as with `keepTree`, and the control asks for
 * each change. `label` is what they are together, such as "Flows", and `leaf` what one is, such as "flow". The browser remembers which folders are closed.
 */
export const TreeControl = defineTemplate<
  {
    label: string;
    leaf: string;
    entries: readonly TreeEntry[];
    actions: TreeActions;
    /** What is asked before something other than a folder is removed. */
    removeQuestion: string;
    /** Instead of the tree, when there is nothing in it. */
    emptyText: string;
    isLoaded?: boolean;
    search?: string;
    /** The key of the one that is open. */
    selected?: string;
    mayEdit?: boolean;
    onOpen?: (key: string) => void;
  },
  {
    /** Before the name of one that is not a folder, such as a dot that says how it is. */
    mark: { key: string };
    /** After the name. */
    badges: { key: string };
    /** Beside the menu. `run` does something that can fail, and the tree then says why. */
    buttons: { key: string; isBusy: boolean; run: (what: () => Promise<unknown>) => Promise<boolean> };
    /** More buttons in the menu of an entry. `open` expands the folder. */
    menu: { key: string; isFolder: boolean; open: () => void };
    /** Buttons in a menu for all of it. */
    more: {};
  }
>("f1.tree@1");

/**
 * The configuration of an object, with a control for each field, the checks of the value types, and a button that saves. It follows the object by itself, and
 * shows only the values to somebody who is not an administrator. An object without configuration shows nothing.
 */
export const ConfigurationEditor = defineTemplate<{ object: string }>("f1.configuration@1");
