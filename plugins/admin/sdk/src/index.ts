/** What a plugin uses to have a part of its own in Admin, for what only an administrator decides. Admin provides what it looks like, and knows no plugin. */
import { defineTemplate } from "@f1/sdk/vue";

/**
 * A part of Admin below those of F1 itself, such as the list of clients. Put it in the component that you give to `fillTemplate`, with the type of the
 * object that the part is about:
 *
 *     export default definePluginUi({ fills: [fillTemplate(AdminPartTemplate, { type: agentsType, title: "Agents", component: AgentsPart })] });
 *
 *     <AdminPartTemplate title="Agents">
 *       <p>What the part shows</p>
 *     </AdminPartTemplate>
 *
 * The component gets the property `canChange`, which is whether this browser belongs to an administrator and is connected. F1 decides, but offer nothing that it
 * would refuse. What needs only settings is `pluginConfiguration` instead, which Admin shows without any UI.
 */
export const AdminPartTemplate = defineTemplate<{ title: string }, { default: {} }>("admin.part@1");
