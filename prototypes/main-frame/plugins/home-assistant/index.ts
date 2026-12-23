// A plugin without a view. It only shows something in the footer.
import { definePlugin } from "../../sdk/index.ts";
import Status from "./Status.vue";
export default definePlugin({ status: Status });
