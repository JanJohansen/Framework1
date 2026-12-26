/**
 * What a plugin uses to decide how its own objects look in the Explorer. There are only names here, and the Explorer provides what they show, so that
 * a change of its look reaches every plugin at once.
 */
import type { LiveObject } from "@f1/sdk";
import { defineTemplate } from "@f1/sdk/vue";

/** What each slot gets: the object as it is now. */
export type ObjectSlot = { object: LiveObject };

/**
 * An object in the Explorer. Put it in the component that you give to `fillTemplate`, and fill the tabs that are to be different:
 *
 *     <ObjectTemplate>
 *       <template #control="{ object }">{{ object.name }} is on<PortTable :ports="['brightness']" /></template>
 *       <template #links />
 *     </ObjectTemplate>
 *
 * Each slot is a whole tab. Left out, a tab is the generic one, and one that is filled with nothing is removed. The component itself gets the property `id`.
 */
export const ObjectTemplate = defineTemplate<
  {},
  {
    /** The ports, with their values and controls. */
    control: ObjectSlot;
    /** The configuration, and what is recorded. */
    configuration: ObjectSlot;
    /** What leads to the object, and who subscribes to it. */
    links: ObjectSlot;
    /** What is known of it, and the tags that users have given it. */
    about: ObjectSlot;
    /** The debug ports. */
    debug: ObjectSlot;
  }
>("explorer.object@1");

/**
 * An object with everything that the Explorer shows of it, for a view of any plugin, such as the panel beside a flow: its ports with their controls and
 * history, its tags and configuration, and the look that a plugin has made for it. What the user does there happens at once.
 *
 *     <ObjectProperties v-if="isOffered" id="hue/lamp-3" />
 *
 * It has the tabs of the Explorer. A panel with tabs of its own uses one `part` in each: `control` is the ports, and `about` is the rest, without the subscribers and the recording, which are only in the Explorer itself.
 *
 * What leads to another object opens the Explorer there. A view that can show some objects itself gives `openObject`, which gets the ID of what was clicked
 * and says whether it has shown it.
 *
 * `useIsOffered(ObjectProperties)` tells whether the Explorer is there. Everything about the object is followed as long as this is on the page.
 */
export const ObjectProperties = defineTemplate<{ id: string; part?: "control" | "about"; openObject?: (id: string) => boolean }>("explorer.properties@1");

/**
 * The ports of the object in a table, as in the generic tab "Control": with their controls, buttons, values and history. `ports` are the names of those that
 * are shown, in that order, and without it there are all of them.
 */
export const PortTable = defineTemplate<{ ports?: readonly string[] }>("explorer.ports@1");

/**
 * A box with a title, around things that belong together. Rows reach its edges, and `spaced` puts some space around anything else:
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
