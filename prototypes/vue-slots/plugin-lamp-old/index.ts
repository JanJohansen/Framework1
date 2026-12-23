import * as vue from "vue";
import LampNode from "./LampNode.vue";
import LampObject from "./LampObject.vue";
import LampObjectOwnLayout from "./LampObjectOwnLayout.vue";
export const builtWith = typeof __BUILT_WITH__ === "undefined" ? "development" : __BUILT_WITH__;
export const vueCopy = vue.h;
export { LampNode, LampObject, LampObjectOwnLayout };
declare const __BUILT_WITH__: string;
