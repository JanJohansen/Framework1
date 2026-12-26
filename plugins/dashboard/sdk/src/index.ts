/**
 * What a plugin uses to decide how its objects look on a dashboard. There are only names here, and the dashboard plugin provides what they show, so that
 * a change of its look reaches every plugin at once.
 */
import { defineTemplate } from "@f1/sdk/vue";

/**
 * A card with an object on a dashboard. Put it in the component that you give to `fillTemplate`, and fill what is to be different:
 *
 *     <CardTemplate>
 *       <template #body="{ width, height }"><Dimmer :lamp="id" :width="width" :height="height" /></template>
 *     </CardTemplate>
 *
 * A slot that is left out is the generic one, and one that is filled with nothing is removed. The component itself gets the property `id`, the ID of the object.
 * While the dashboard is edited, nothing on the card can be used.
 */
export const CardTemplate = defineTemplate<
  {
    /** Called when the user clicks the name. Without it, the object is opened in the Explorer. */
    onOpen?: () => void;
  },
  {
    /** The name at the top. */
    heading: { name: string };
    /** Everything below the heading, with the room that there is, in pixels. It follows the size that the user gives the card. */
    body: { width: number; height: number };
  }
>("dashboard.card@1");
